import { MONKEY_HEIGHT } from '../physics/bodies';
import type { MonkeyBody } from '../physics/monkey_body';
import { STEP } from '../physics/world';
import type { Pace } from '../ports/monkey';
import type { Place, RestPose, Scenery, Spot } from '../ports/scenery';
import type { Outcome } from '../ports/motor';
import type { MoveContext } from './move';
import { walkTo } from './walking';

// Pixels of the road per 60 Hz step. Far away nobody can measure his steps, and at the pace of the
// road the end of the garden would be 8 s away: he covers it a little faster, and much faster when called.
const SPEEDS: Record<Pace, number> = { walk: 5, run: 15, chase: 15 };
// How long he takes to sit down or to get up, in ms, and how high he hops for it, in his own px.
const SETTLE_MS = 260;
const HOP = 14;
// How far his soles hang under what he rests on, in his own px.
const HANG: Record<RestPose, number> = { sit: 17 };
// The walk on the road ends within 10 px of the way: he makes up for it over this part of it.
const MERGE = 0.15;

interface Trip {
    name: string;
    // The body put there: another one when the page was measured again.
    body: MonkeyBody;
    // How far he is on the way, then how far he is into the seat, each from 0 to 1.
    part: number;
    settled: number;
    // How far from the way he left the road.
    beside: number;
    walking?: boolean;
    // Got where he was going, and nothing has called him back since.
    staying?: boolean;
}

export interface OutingOptions {
    body: () => MonkeyBody;
    scenery: () => Scenery | undefined;
}

// His walks in the background: where he is there, which the body is told at each frame, as the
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

    // How he rests, once he does. The hand may have taken him since the last frame.
    get pose(): RestPose | undefined {
        const { name, settled = 0 } = this.#trip ?? {};
        return name !== undefined && settled > 0 && this.#options.body().away
            ? this.#place(name)?.pose
            : undefined;
    }

    // Before anything else in a frame: he may have been taken from there, or the picture may be gone,
    // and he falls from where he was.
    follow(): void {
        const trip = this.#trip;
        if (!trip) {
            return;
        }
        const body = this.#options.body();
        const place = this.#place(trip.name);
        if (!place || (body === trip.body && !body.away)) {
            body.comeForward();
            this.#trip = undefined;
            return;
        }
        trip.body = body;
        trip.walking = false;
        this.#put(trip, place);
    }

    // Walks off the road to a place, and settles there.
    *go(
        context: MoveContext,
        name: string,
        asked?: Pace,
    ): Generator<void, Outcome> {
        // As in `walkTo`, the director's free JSON may hold a null.
        const pace = asked ?? 'walk';
        if (this.#trip?.name !== name) {
            yield* this.comeBack(context, pace);
            const walked = yield* walkTo(
                context,
                () => this.#place(name)?.at(0),
                pace,
            );
            const start = this.#place(name)?.at(0);
            if (walked === 'failed' || !start || context.world().zeroGravity) {
                return 'failed';
            }
            const body = this.#options.body();
            this.#trip = {
                name,
                body,
                part: 0,
                settled: 0,
                beside: body.position.x - start.x,
            };
        }
        yield* this.#advance(context, 1, pace);
        yield* this.#settle(context, 1);
        if (!this.away) {
            return 'failed';
        }
        this.#trip.staying = true;
        return 'done';
    }

    // Gets up, and back to the road the way he came.
    *comeBack(context: MoveContext, pace?: Pace): Generator<void, undefined> {
        if (this.#trip) {
            this.#trip.staying = false;
        }
        yield* this.#settle(context, 0);
        yield* this.#advance(context, 0, pace ?? 'run');
        this.#options.body().comeForward();
        this.#trip = undefined;
    }

    // Each frame of the way, to one end or the other. Over as soon as he is no longer there.
    *#advance(
        { elapsed, stance, world }: MoveContext,
        to: 0 | 1,
        pace: Pace,
    ): Generator<void, undefined> {
        for (;;) {
            const trip = this.#trip;
            const place = trip && this.#place(trip.name);
            if (!trip || !place) {
                return;
            }
            // No blast reaches him here: he waits for it before he comes any nearer.
            if (to === 0 && world().bombs().length > 0) {
                yield;
                continue;
            }
            if (trip.part === to) {
                return;
            }
            const step = (SPEEDS[pace] * elapsed()) / STEP / place.length;
            const from = place.at(trip.part);
            trip.part = towards(trip.part, to, step);
            trip.walking = true;
            stance.pace = pace;
            stance.facing = place.at(trip.part).x < from.x ? 'left' : 'right';
            this.#put(trip, place);
            yield;
        }
    }

    *#settle({ elapsed }: MoveContext, to: 0 | 1): Generator<void, undefined> {
        for (;;) {
            const trip = this.#trip;
            const place = trip && this.#place(trip.name);
            if (!trip || !place || trip.settled === to) {
                return;
            }
            trip.settled = towards(trip.settled, to, elapsed() / SETTLE_MS);
            this.#put(trip, place);
            yield;
        }
    }

    #place(name: string): Place | undefined {
        return this.#options.scenery()?.place(name, MONKEY_HEIGHT);
    }

    #put({ body, part, settled, beside }: Trip, place: Place): void {
        const way = place.at(part);
        const { x, y, size } = between(way, place.rest, settled);
        const lift =
            HOP * Math.sin(Math.PI * settled) - HANG[place.pose] * settled;
        const off = beside * Math.max(0, 1 - part / MERGE);
        body.recede({ x: x + off, y: y - lift * size }, size);
    }
}

const towards = (value: number, to: 0 | 1, step: number): number =>
    to === 1 ? Math.min(1, value + step) : Math.max(0, value - step);

const between = (from: Spot, to: Spot, t: number): Spot => ({
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
    size: from.size + (to.size - from.size) * t,
});
