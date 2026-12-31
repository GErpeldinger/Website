import type { Point } from '../events/game_events';
import { MONKEY_HEIGHT } from '../physics/bodies';
import type { MonkeyBody } from '../physics/monkey_body';
import {
    onPage,
    ontoRoof,
    onwardFrom,
    outOf,
    own,
    STEP,
    stillAt,
    type Course,
    type Limbs,
    type Out,
    type RoofSpot,
    type Shown,
} from '../physics/world';
import type { Pace, Pose } from '../ports/monkey';
import type { Roofs, Scenery } from '../ports/scenery';
import type { Outcome } from '../ports/motor';
import { cutOf, isCut, isWhole } from './cut';
import type { MoveContext } from './move';
import { toPlace } from './place_course';
import { walkTo } from './walking';

// The walk on the road ends within 10 px of the way: he makes up for it over this part of it.
const MERGE = 0.15;

interface Trip {
    // A place, or a way onto a roof.
    readonly to: string;
    // On a way onto a roof: the picture it is in, which another one may replace.
    readonly roofs?: Roofs | undefined;
    // Read again at each frame, as the picture may move.
    readonly course: () => Course | undefined;
    // The body put there: another one when the page was measured again.
    body: MonkeyBody;
    // How far he is on it.
    part: number;
    // How far from the way he left the road, on the page.
    beside: number;
    shown?: Shown;
    walking?: boolean;
    // Got where he was going, and nothing has called him back since.
    staying?: boolean;
    // In the air, on his way out: there is no way back.
    leaps?: boolean;
    // Of the page he leaps to, which may take another size meanwhile.
    scale?: number;
}

export interface OutingOptions {
    body: () => MonkeyBody;
    scenery: () => Scenery | undefined;
}

// His walks and his climbs in the background: where he is there, which the body is told at each frame, as the
// picture may move. The physics has no part in it.
export class Outing {
    readonly #options: OutingOptions;
    #trip: Trip | undefined;

    constructor(options: OutingOptions) {
        this.#options = options;
    }

    // From the moment he leaves the road until he is back on it, or taken from there.
    get away(): boolean {
        return this.#trip !== undefined;
    }

    // Between the road and the place, whatever was taking him to one or the other: he can't stay there.
    get astray(): boolean {
        return this.away && !this.seated;
    }

    // At rest in the place he went to.
    get seated(): boolean {
        return this.#trip?.staying === true;
    }

    get walking(): boolean {
        return this.#trip?.walking === true;
    }

    // The roof he is going onto, or is on, and how far he is.
    get roof(): RoofSpot | undefined {
        const trip = this.#trip;
        return trip?.roofs && !trip.leaps
            ? { roof: trip.to, part: trip.part }
            : undefined;
    }

    // How he holds himself there, unless he is free to. The hand may have taken him since the last frame.
    get pose(): Pose | undefined {
        return this.#shown?.pose;
    }

    get limbs(): Limbs | undefined {
        return this.#shown?.limbs;
    }

    // What is in front of him there, from his middle.
    get cut(): Point[][] | undefined {
        const shown = this.#shown;
        const outlines = shown && this.#options.scenery()?.hiddenAt(shown.z);
        return outlines && cutOf(outlines, this.#options.body(), this.#scale);
    }

    // That point of the page is on something in front of him there.
    hides(at: Point): boolean {
        const { position, drawn } = this.#options.body();
        return isCut(this.cut ?? [], {
            x: (at.x - position.x) / drawn,
            y: (at.y - position.y) / drawn,
        });
    }

    get #shown(): Shown | undefined {
        return this.#options.body().away ? this.#trip?.shown : undefined;
    }

    // Before anything else in a frame: he may have been taken from there, or the picture may be gone,
    // and he falls from where he was.
    follow(): void {
        this.#keepUp();
        const trip = this.#trip;
        if (!trip) {
            return;
        }
        const body = this.#options.body();
        const course = trip.course();
        // On a page measured again he keeps his place in the picture, but leaps to nothing: its point was of the old page.
        const isLost = body === trip.body ? !body.away : trip.leaps === true;
        if (!course || isLost) {
            this.#land();
            return;
        }
        trip.body = body;
        trip.walking = false;
        this.#put(trip, course);
    }

    // Walks off the road to a place, and settles there.
    *go(
        context: MoveContext,
        name: string,
        asked?: Pace,
    ): Generator<void, Outcome> {
        // As in `walkTo`, the director's free JSON may hold a null.
        const pace = asked ?? 'walk';
        const course = (): Course | undefined => {
            const place = this.#options.scenery()?.place(name, MONKEY_HEIGHT);
            return place && toPlace(place);
        };
        if (this.#trip?.to !== name) {
            yield* this.comeBack(context, pace);
            const start = (): Point | undefined => {
                const at = course()?.at(0);
                return at && onPage(at, this.#scale);
            };
            const walked = yield* walkTo(context, start, pace);
            if (walked === 'done') {
                this.#leave(context, name, course);
            }
        }
        yield* this.#advance(context, 2, pace);
        if (!this.#trip) {
            return 'failed';
        }
        this.stay();
        return 'done';
    }

    // To a part of the way onto a roof, from the road or from another part of it.
    *climb(
        context: MoveContext,
        { id, part }: { id: string; part: number },
        pace: Pace,
    ): Generator<void, boolean> {
        if (this.#trip) {
            this.#trip.staying = false;
        }
        if (this.#trip?.to !== id) {
            const roofs = this.#roofs;
            const course = this.#courseOnto(id);
            if (!this.away) {
                this.#leave(context, id, course, roofs);
            } else if (!this.#turnTo(id, course)) {
                return false;
            }
        }
        yield* this.#advance(context, part, pace);
        if (part === 0) {
            this.#land();
            return true;
        }
        return this.#trip?.to === id && this.#trip.part === part;
    }

    // From the roof he is on towards us, until he is at an edge of the page: his hands or his feet take it next.
    *leap(context: MoveContext, step: Out): Generator<void, boolean> {
        const from = this.roof;
        const roofs = this.#roofs;
        const scale = this.#scale;
        const course = from && roofs && outOf(roofs, from, step);
        if (!course) {
            return false;
        }
        const body = this.#options.body();
        // No blast reaches him in the picture: he waits for it before he comes any nearer.
        while (this.away && context.world().bombs().length > 0) {
            yield;
        }
        if (!this.#trip || this.#options.body() !== body) {
            return false;
        }
        context.stance.facing =
            course.at(1).x < course.at(0).x ? 'left' : 'right';
        this.#trip = {
            ...this.#trip,
            course: (): Course => course,
            part: 0,
            beside: 0,
            leaps: true,
            scale,
            staying: false,
        };
        yield* this.#advance(context, 1, 'run');
        if (!this.away) {
            return false;
        }
        this.#trip = undefined;
        this.#options.body().comeForward(false);
        return true;
    }

    // He is where he wanted to be.
    stay(): void {
        if (this.#trip) {
            this.#trip.staying = true;
        }
    }

    // Gets up, and back to the road the way he came.
    *comeBack(context: MoveContext, pace?: Pace): Generator<void, undefined> {
        if (this.#trip) {
            this.#trip.staying = false;
        }
        if (this.#trip?.leaps) {
            this.#land();
            return;
        }
        yield* this.#advance(context, 0, pace ?? 'run');
        this.#land();
    }

    // Back in front: on the road, or falling from where he was.
    #land(): void {
        this.#options.body().comeForward();
        this.#trip = undefined;
    }

    // The picture is in his own px (`Scenery`).
    get #scale(): number {
        return this.#options.scenery()?.scale ?? this.#options.body().scale;
    }

    get #roofs(): Roofs | undefined {
        return this.#options.scenery()?.roofs;
    }

    // From where he is on the road.
    #courseOnto(id: string): () => Course | undefined {
        const { x } = own(this.#options.body().position, this.#scale);
        return () => {
            const roofs = this.#roofs;
            return roofs && ontoRoof(roofs, id, x);
        };
    }

    // The picture has other ways at another size: he stays where he is on his roof.
    #keepUp(): void {
        const [trip, spot, roofs] = [this.#trip, this.roof, this.#roofs];
        if (!trip?.roofs || !spot || !roofs) {
            return;
        }
        const now = stillAt(trip.roofs, spot, roofs);
        this.#trip = {
            ...trip,
            roofs,
            ...(now &&
                now.roof !== spot.roof && {
                    to: now.roof,
                    part: now.part,
                    course: this.#courseOnto(now.roof),
                }),
        };
    }

    // From a roof he goes on to another one, if the way there passes by it.
    #turnTo(to: string, course: () => Course | undefined): boolean {
        const roofs = this.#roofs;
        const part = roofs && this.roof && onwardFrom(roofs, this.roof, to);
        if (!this.#trip || part === undefined) {
            return false;
        }
        this.#trip = { ...this.#trip, to, course, part };
        return true;
    }

    // Off the road, where he is, unless there is no such way or he would float away.
    #leave(
        { world }: MoveContext,
        to: string,
        course: () => Course | undefined,
        roofs?: Roofs,
    ): void {
        const start = course()?.at(0);
        const body = this.#options.body();
        if (start && !world().zeroGravity) {
            this.#trip = {
                to,
                roofs,
                course,
                body,
                part: 0,
                beside: body.position.x - start.x * this.#scale,
            };
        }
    }

    // Put on another way to where he is, he is not on the one he was told a part of. The road is the same for all.
    #onItsWay(part: number, way: string | undefined): Trip | undefined {
        return part === 0 || this.#trip?.to === way ? this.#trip : undefined;
    }

    // Each frame of the way, to a point of it. Over as soon as he is no longer there.
    *#advance(
        context: MoveContext,
        to: number,
        pace: Pace,
    ): Generator<void, undefined> {
        const { elapsed, stance } = context;
        const way = this.#trip?.to;
        for (;;) {
            const trip = this.#onItsWay(to, way);
            const course = trip?.course();
            if (!trip || !course) {
                return;
            }
            const back = to < trip.part;
            if ((to === 0 || back) && this.#isWaiting(context)) {
                yield;
                continue;
            }
            if (trip.part === to) {
                return;
            }
            const leg = back ? Math.ceil(trip.part) - 1 : Math.floor(trip.part);
            const step = elapsed() / STEP / course.stepsOf(leg, pace);
            const from = course.at(trip.part);
            trip.part = back
                ? Math.max(to, leg, trip.part - step)
                : Math.min(to, leg + 1, trip.part + step);
            const { x, walks } = course.at(trip.part);
            trip.walking = walks === true;
            if (walks) {
                stance.pace = pace;
                stance.facing = x < from.x ? 'left' : 'right';
            }
            this.#put(trip, course);
            yield;
        }
    }

    // Nearer the road, he keeps away from a bomb, but not where nothing of him shows.
    #isWaiting({ world }: MoveContext): boolean {
        return world().bombs().length > 0 && !isWhole(this.cut ?? []);
    }

    #put(trip: Trip, course: Course): void {
        const { body, part, beside, scale = this.#scale } = trip;
        const shown = course.at(part);
        trip.shown = shown;
        const off = beside * Math.max(0, 1 - part / MERGE);
        const { x, y } = onPage(shown, scale);
        // The page measured again after the picture, his body is of the size he had.
        body.recede({ x: x + off, y }, (shown.size * scale) / body.scale);
    }
}
