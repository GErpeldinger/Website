import { Body } from 'matter-js';
import type { EventBus } from '../events/event_bus';
import type { GameEvents, LostWay, Point } from '../events/game_events';
import type { Bounds, Backdrop } from './bodies';
import type { Grip, Surroundings } from './grip';
import { drawnAt } from './holds';
import { arrive } from './leap_out';
import type { MonkeyBody } from './monkey_body';
import { OwnPage } from './own_page';
import { onPage, ownPiece } from './own_px';
import { ownGoal, perchOnPage, wayOnPage } from './own_ways';
import { tilt } from './motion';
import { partsOf } from './roof_legs';
import { roofOf } from './roof_way';
import { bearing, ON_FEET, OVER, type Running } from './running';
import type { Piece, Pieces } from './pieces';
import {
    armsUp,
    dropTo,
    leapTo,
    letDown,
    pullUp,
    reachFor,
    snatch,
    springTo,
    type Grasp,
    type Posture,
    type Stroke,
} from './strokes';
import type { Step } from './steps';
import {
    Ways,
    type Asking,
    type Goal,
    type Grip as Target,
    type Perch,
    type RoofSpot,
    type Start,
    type Way,
} from './ways';

export type { Out } from './steps';
export type { Goal, Perch, RoofSpot, Way };

// On his feet he walks, and nothing bears him in the picture: the rest is this one's.
export type Hold = Exclude<Step, { type: 'walk' | 'roof' }>;

export interface ClimbOptions {
    events: EventBus<GameEvents>;
    random: () => number;
    // Under reduced motion, no jump higher than twice himself.
    tall: boolean;
    bounds: Bounds;
    pieces: Pick<Pieces, 'edges' | 'holds' | 'pinned'>;
    grip: Pick<Grip, 'at' | 'climb' | 'holds' | 'open' | 'passOn' | 'settle'>;
    // What the page shows behind its pieces. Nothing when not said.
    backdrop?: (() => Backdrop) | undefined;
    monkey: () => MonkeyBody | undefined;
}

// How he is as he climbs, for the Look: a pull-up is over an edge, up or down.
export interface Climbing {
    pose: 'climb' | 'pullup';
    posture: Posture;
}

// What is left of the lean he starts with, after each step.
const LEANS = 0.8;
// Swinging, or a little aside, he starts from where he is: it is made up for in this part of the move.
const CAUGHT_UP = 0.3;
// A hold has not moved if it is this near.
const SAME = 3;
// By his hands with nothing more to do, he lets go after this many steps.
const WAITS = 150;

const NOTHING: Backdrop = {};

// He goes from hold to hold in front of the page, one move at a time: his hands are on the edges as they
// are drawn, and what they hold takes him down with it. The way there is worked out once for the pieces
// as they hang. All of it in his own px: what comes from the page is turned into them, and back
// (`own_px.ts`). The steps of a way stay so, but for where he walks to.
export class Climb {
    readonly #options: ClimbOptions;
    readonly #backdrop: () => Backdrop;
    readonly #page: OwnPage<Piece>;
    #running: Running | undefined;
    // Where his hands ended, and which one goes first next.
    #at: Target | undefined;
    #right = true;
    #weightless = false;
    #shown: Climbing | undefined;
    #ended: 'done' | 'failed' = 'failed';
    #ways: { key: string; backdrop: Backdrop; ways: Ways } | undefined;
    // The places of those ways, on the page.
    #perches: { of: unknown; all: readonly Perch[] } | undefined;
    #waited = 0;
    // What the way he last took onto a roof starts by.
    #last: string | undefined;

    constructor(options: ClimbOptions) {
        this.#options = options;
        this.#page = new OwnPage(options);
        this.#backdrop = options.backdrop ?? ((): Backdrop => NOTHING);
    }

    // The monkey as he sees himself.
    get #own(): { middle: Point; soles: Point } | undefined {
        const him = this.#options.monkey();
        return (
            him && {
                middle: this.#page.own(him.position),
                soles: this.#page.own(him.soles),
            }
        );
    }

    get state(): 'climbing' | 'done' | 'failed' {
        return this.#running ? 'climbing' : this.#ended;
    }

    // In his own px. Undefined once he is on his feet, or holds on by himself no more.
    get shown(): Climbing | undefined {
        return this.#shown;
    }

    // The standing places he can climb to from the floor, on the page.
    get perches(): readonly Perch[] {
        const { perches: of } = this.#among;
        if (this.#perches?.of !== of) {
            const { scale } = this.#page;
            const all = of.map((perch) => perchOnPage(perch, scale));
            this.#perches = { of, all };
        }
        return this.#perches.all;
    }

    // By his hands already, or near something to hold or to land on.
    get canHold(): boolean {
        return this.#options.monkey()?.hanging === true || this.isNearHold;
    }

    // In the air, his hands take it from there.
    get canSnatch(): boolean {
        return this.#options.monkey()?.grounded === false && this.isNearHold;
    }

    // Within reach is something to hold, or to land on.
    get isNearHold(): boolean {
        const him = this.#options.monkey();
        return (
            him !== undefined &&
            !this.#weightless &&
            // Before his ways are worked out, which may take a few ms.
            !him.onFloor &&
            !him.hanging &&
            !him.away &&
            him.size === 1 &&
            this.#among.isNear(this.#page.own(him.position))
        );
    }

    // Another number each time he looks at the page and something has changed there, its picture included.
    get version(): number {
        return this.#among.version;
    }

    // Whether his hands still have all they need on the way.
    isOpen(steps: Way['steps']): boolean {
        return steps.every((step) => !('to' in step) || this.#isThere(step.to));
    }

    // How he feels like going, for all of one trip.
    mood(): number {
        return 1 + this.#options.random();
    }

    // He didn't get there, and that is never silent.
    lose(reason: LostWay): void {
        this.#options.events.emit('go.failed', { reason });
    }

    // A part of a way onto a roof is over.
    passed({ id, part }: { id: string; part: number }): void {
        const { roofs } = this.#backdrop();
        const roof = roofs && roofOf(roofs, id);
        const on = roof && partsOf(roof)[part - 2]?.on;
        if (roof && part === 1) {
            this.#last = roof.by;
        }
        if (on !== undefined) {
            this.#options.events.emit('monkey.stepped', { on });
        }
    }

    // What he would do to get there from a point of the road, at a run.
    wayFrom(x: number, goal: Goal): Way | undefined {
        const { floor, scale } = this.#page;
        const soles = { x: x / scale, y: floor };
        return this.#find({ soles }, goal, { hurries: true });
    }

    // The nearest to `x` he can walk to on what he stands on.
    alongFooting(x: number): number {
        const him = this.#own;
        const { scale } = this.#page;
        return him ? this.#among.alongFooting(him.soles, x / scale) * scale : x;
    }

    // He stands on a piece that hangs, not on the road nor on a loose one.
    get isUp(): boolean {
        const him = this.#own;
        return him !== undefined && this.#among.isUpOn(him.soles);
    }

    // What he does to get there from where he is: undefined when there is no way.
    way(
        goal: Goal,
        asking: Pick<Asking, 'mood' | 'hurries'> = {},
        from?: RoofSpot,
    ): Way | undefined {
        const him = this.#own;
        if (from) {
            return this.#find(from, goal, asking);
        }
        if (!him) {
            return undefined;
        }
        const hands = this.#hands;
        return this.#find(
            hands
                ? { id: hands.id, hands: hands.at }
                : this.canSnatch
                  ? { middle: him.middle }
                  : { soles: him.soles },
            goal,
            asking,
        );
    }

    #find(
        start: Start,
        goal: Goal,
        asking: Pick<Asking, 'mood' | 'hurries'> = {},
    ): Way | undefined {
        const { tall } = this.#options;
        const { scale } = this.#page;
        const way = this.#among.find(start, ownGoal(goal, scale), {
            ...asking,
            tall,
            last: this.#last,
        });
        return way && wayOnPage(way, scale);
    }

    // From where he is, on his feet or by his hands.
    start(step: Hold): void {
        const { monkey } = this.#options;
        const him = monkey();
        if (step.type === 'drop' && !step.soles) {
            this.#letGo(him);
            return;
        }
        const hands = this.#hands;
        const at = this.#own;
        const stroke = at && this.#strokeOf(step, at, hands);
        if (!him || !stroke) {
            this.#end('failed');
            return;
        }
        const { x, y } = stroke.at(0).at;
        this.#running = {
            type: step.type,
            stroke,
            done: 0,
            off: { x: at.middle.x - x, y: at.middle.y - y },
            from: hands,
            to: 'to' in step ? step.to : undefined,
        };
        this.#ended = 'failed';
        this.#waited = 0;
        him.hang(true);
        this.#show(0);
    }

    // He means it: his landing is no fall.
    #letGo(him: MonkeyBody | undefined): void {
        this.#end('done');
        this.#options.grip.open();
        him?.stepDown();
        him?.launch(0, 0);
    }

    // What his hands are on.
    get #hands(): Target | undefined {
        const { at, holds } = this.#options.grip;
        return at && holds !== undefined
            ? this.#among.gripAt(holds, this.#page.own(at))
            : undefined;
    }

    // Before the engine's step, and the grip's.
    step(around: Surroundings): void {
        this.#weightless = around.weightless;
        const him = this.#options.monkey();
        if (!him || !this.#shown) {
            return;
        }
        if (this.#isOver(him, around)) {
            this.#end('failed');
            return;
        }
        const running = this.#running;
        if (running) {
            this.#move(him, running);
        } else {
            // He waits there for the next move.
            this.#drive(him, this.#shown.posture.at);
            if (++this.#waited > WAITS) {
                this.stop();
            }
        }
    }

    // After it: the move that is over leaves him on his feet, or by his hands.
    settle(): void {
        const him = this.#options.monkey();
        const running = this.#running;
        if (!him || !running || running.done < running.stroke.steps) {
            return;
        }
        this.#running = undefined;
        this.#ended = 'done';
        const lands = ON_FEET.has(running.type);
        this.#at = lands ? undefined : running.to;
        if (lands) {
            const { at } = running.stroke.at(1);
            this.#options.grip.open();
            him.hang(false);
            him.placeAt(onPage(at, this.#page.scale));
            this.#shown = undefined;
        }
    }

    // He lets go, wherever he is.
    stop(): void {
        if (this.#shown) {
            this.#end('failed');
            this.#options.grip.open('failed');
        }
    }

    get #among(): Ways {
        const { pieces } = this.#options;
        const { scale } = this.#page;
        const backdrop = this.#backdrop();
        const ledges = pieces.holds();
        const key = [...ledges, ...pieces.pinned]
            .map(({ id, body: { position, angle } }) =>
                [id, position.x, position.y, angle].join(),
            )
            .join();
        if (this.#ways?.key !== key || this.#ways.backdrop !== backdrop) {
            this.#ways = {
                key,
                backdrop,
                ways: new Ways(
                    ledges.map((piece) => ownPiece(piece, scale)),
                    pieces.pinned.map((piece) => ownPiece(piece, scale)),
                    this.#page,
                    backdrop,
                    (this.#ways?.ways.version ?? 0) + 1,
                ),
            };
        }
        return this.#ways.ways;
    }

    #strokeOf(
        step: Hold,
        { middle, soles: feet }: { middle: Point; soles: Point },
        hands: Grasp | undefined,
    ): Stroke | undefined {
        if (step.type === 'leap') {
            return this.#options.monkey()?.grounded
                ? leapTo(middle, step.to, this.#sinkUnder(feet))
                : snatch(middle, step.to);
        }
        if (step.type === 'out') {
            const { to, soles, taken } = step;
            return arrive(to, soles, { sink: this.#sinkUnder(soles), taken });
        }
        if (step.type === 'lower') {
            return letDown(feet, step.to, this.#sinkUnder(feet));
        }
        if (step.type === 'drop') {
            const { soles } = step;
            return soles && dropTo(hands ?? armsUp(middle), soles);
        }
        if (!hands) {
            return undefined;
        }
        switch (step.type) {
            case 'reach':
                this.#right = this.#firstHand(hands.at, step.to.at);
                return reachFor(hands, step.to, this.#right);
            case 'spring':
                return springTo(hands, step.to);
            case 'rise':
                return pullUp(hands, step.soles, this.#sinkUnder(step.soles));
        }
    }

    #sinkUnder(soles: Point): number {
        return this.#page.sinkAt(onPage(soles, this.#page.scale));
    }

    // The one on the side he goes to, or each in turn.
    #firstHand(from: Point, to: Point): boolean {
        const [aside, up] = [to.x - from.x, Math.abs(to.y - from.y)];
        return aside > up || (aside >= -up && !this.#right);
    }

    // What he held is gone, or what he goes for, or something else has him.
    #isOver(him: MonkeyBody, { held, weightless }: Surroundings): boolean {
        const { type, from, to } = this.#running ?? {};
        const flies = type === 'spring';
        return (
            held !== undefined ||
            weightless ||
            !him.hanging ||
            [flies ? undefined : from, to ?? this.#at].some(
                (target) => target && !this.#isThere(target),
            )
        );
    }

    #isThere({ id, at }: Target): boolean {
        const piece = this.#options.pieces
            .holds()
            .find((other) => other.id === id);
        return (
            piece !== undefined &&
            Math.abs(drawnAt(ownPiece(piece, this.#page.scale), at.x) - at.y) <=
                SAME
        );
    }

    #move(him: MonkeyBody, running: Running): void {
        running.done++;
        const part = Math.min(1, running.done / running.stroke.steps);
        const at = this.#show(part);
        const bears = bearing(running, part, at);
        if (bears) {
            this.#options.grip.climb(
                bears.id,
                onPage(bears.at, this.#page.scale),
                onPage(at, this.#page.scale),
            );
        } else {
            this.#options.grip.passOn();
        }
        this.#drive(him, at);
    }

    // Where he is to be at the end of this step.
    #show(part: number): Point {
        const running = this.#running;
        if (!running) {
            return { x: 0, y: 0 };
        }
        const { off, stroke, type } = running;
        const posture = stroke.at(part);
        const left = Math.max(0, 1 - part / CAUGHT_UP);
        const at = {
            x: posture.at.x + off.x * left,
            y: posture.at.y + off.y * left,
        };
        this.#shown = {
            pose: OVER.has(type) ? 'pullup' : 'climb',
            posture: { ...posture, at },
        };
        return at;
    }

    #drive({ body }: MonkeyBody, to: Point): void {
        const { x, y } = body.position;
        const at = onPage(to, this.#page.scale);
        Body.setVelocity(body, { x: at.x - x, y: at.y - y });
        Body.setAngle(body, tilt(body.angle) * LEANS);
        Body.setAngularVelocity(body, 0);
    }

    #end(ended: 'done' | 'failed'): void {
        const { grip, monkey } = this.#options;
        const him = monkey();
        this.#running = undefined;
        this.#at = undefined;
        this.#shown = undefined;
        this.#ended = ended;
        grip.settle();
        // In the middle of a leap, nothing holds him.
        if (grip.holds === undefined && him?.hanging) {
            him.hang(false);
        }
    }
}
