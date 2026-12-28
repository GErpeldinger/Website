import { Body } from 'matter-js';
import type { Point } from '../events/game_events';
import {
    MONKEY_HEIGHT,
    monkeyAwayFilter,
    monkeyBody,
    monkeyFilter,
    monkeyFlyingFilter,
    monkeyPassingFilter,
} from './bodies';
import { tilt } from './motion';
import { isGrounded } from './rules';
import { Stay } from './stay';

// Within this of the goal he has arrived.
const ARRIVED = 10;
// In zero gravity he paddles, at this much of the walk's speed: a rocket would not read as legs.
const SWIM = 0.6;
// A step that moves him less than this is no progress. After this many in a row he hops.
const NO_PROGRESS = 0.5;
const STUCK_STEPS = 22;
const HOP = -9;
// Hops in a row that got him nowhere: the way is blocked.
const MAX_HOPS = 3;
// Under gravity, a body that stays this near one spot for this many steps is held up by something, if
// only wedged between pieces.
const WEDGED_STEPS = 22;
// Up on the page where he can't stay, he leaves after this many steps: on his feet he may only be
// landing, and with nothing under him, this slow, he may be at the top of a throw.
const TRAPPED_STEPS = 6;
const HANGING_STEPS = 22;
const HANGING = 2;
// In the air for this many steps before touching down counts as a fall.
const MIN_AIR_STEPS = 6;
// Sent flying faster than a hop, he tumbles until he has stood for this many steps.
const TUMBLE_SPEED = 10;
const SETTLE_STEPS = 10;
// His soles are on the floor, for a jump he means, within this of it.
const ON_FLOOR = 8;
// ... and for a hop within this: on the corner of what lies on the floor, he still gets over it. Higher up,
// a hop would land him where he was.
const LOW = 20;
// He takes off at this speed, in pixels per step, gains this much at each up to his full speed, then
// a little for ever: the visitor can dodge him for a while, and never outruns him. At full speed he
// breaks what he strikes (`shock.ts`), and not before.
const TAKE_OFF = 5;
const ACCELERATION = 0.6;
const FULL_SPEED = 22;
const GAIN = 0.04;
// Out of the background, he is back to his own size at this much a step: a quarter of a second from
// the far end of the garden.
const GROWTH = 0.035;
// How much of the way to his new tilt he turns at each step.
const TURN = 0.2;

export interface Landing {
    // How fast he came down, in pixels per step.
    speed: number;
}

interface Goal {
    x: number;
    // Only for a swim: without it he stays at his height.
    y?: number;
    speed: number;
}

interface Flight {
    to: Point;
    speed: number;
}

// The monkey's body: a rectangle that walks by velocity (swims, in zero gravity), hops when it is stuck against
// something, stands back up after a fall, and notices when it lands. The world steps it; the Motor
// only says where to go.
export class MonkeyBody {
    readonly body: Body;
    readonly #floor: number;
    #goal: Goal | undefined;
    // The way he is going, and the furthest he has got that way (x, or its opposite going left).
    #direction = 0;
    #reach = 0;
    #stuck = 0;
    #hops = 0;
    // In zero gravity the goal is a point in the air: the nearest he has been to it.
    #nearest = Infinity;
    // Carried away in zero gravity: the swim waits, and starts its count again after.
    #flung = false;
    // The way he faces for a goal: it only turns once the goal is further than he can arrive
    // from, so that he does not flip while he swims straight up or down.
    #facing: -1 | 1 = 1;
    #airSteps = 0;
    #fall = 0;
    #standing = 0;
    #tumbling = false;
    // Thrown by his own jump: fast, but he is not tumbling and its landing is no fall.
    #leaping = false;
    #supported = false;
    #trapped = false;
    // Up on the page where he can't stay, for so many steps.
    #misplaced = 0;
    readonly #stay = new Stay();
    #flight: Flight | undefined;
    // In front of the page, from his take-off or from where it held him, until he is back on the floor and
    // clear of the pieces: up there he may find no way down. In zero gravity, until he is clear.
    #aloft = false;
    // Passing through the loose pieces, or told to stop and waiting to be clear of them.
    #through: 'off' | 'on' | 'ending' = 'off';
    // The ceiling and the side walls collide with him.
    #walled = false;
    // By his hands, from an edge: it moves him, not his legs.
    #hanging = false;
    // In the background, where nothing reaches him and his legs are not the body's.
    #away = false;
    #size = 1;

    constructor(x: number, floor: number) {
        this.body = monkeyBody(x, floor);
        this.#floor = floor;
    }

    get position(): Point {
        return { x: this.body.position.x, y: this.body.position.y };
    }

    get angle(): number {
        return this.body.angle;
    }

    get grounded(): boolean {
        return (
            this.#away ||
            (!this.#hanging &&
                isGrounded(
                    this.body.velocity.y,
                    this.#soles,
                    this.#floor,
                    this.#supported || this.#stay.steps >= WEDGED_STEPS,
                ))
        );
    }

    get away(): boolean {
        return this.#away;
    }

    // How big he looks, from 1 on the page: less in the background, and until he has grown back.
    get size(): number {
        return this.#size;
    }

    // The y of the top of his head.
    get top(): number {
        return this.body.position.y - MONKEY_HEIGHT / 2;
    }

    // His soles are at the floor (not on a piece above it), moving or not.
    get onFloor(): boolean {
        return this.#soles >= this.#floor - ON_FLOOR;
    }

    get #soles(): number {
        return this.body.position.y + MONKEY_HEIGHT / 2;
    }

    // In the air by his own jump, until he is on his feet again.
    get leaping(): boolean {
        return this.#leaping;
    }

    // Where he is walking to, until he arrives or is told to stop.
    get destination(): number | undefined {
        return this.#goal?.x;
    }

    // -1 to the left, 1 to the right, 0 when he is neither walking nor flying.
    get heading(): -1 | 0 | 1 {
        return this.#goal || this.#flight ? this.#facing : 0;
    }

    // Sent flying, and not on his feet again yet.
    get tumbling(): boolean {
        return this.#tumbling;
    }

    // Flying, as super-monkey, until he is told to stop or a blast throws him.
    get flying(): boolean {
        return this.#flight !== undefined;
    }

    // Passing in front of the page: no pinned piece stops him, or holds him up.
    get aloft(): boolean {
        return this.#aloft;
    }

    // The middle of the ground he takes.
    get soles(): Point {
        return { x: this.position.x, y: this.top + MONKEY_HEIGHT };
    }

    // By his hands, from an edge.
    get hanging(): boolean {
        return this.#hanging;
    }

    // What holds him up is no place to stay: he is about to leave it.
    get trapped(): boolean {
        return this.#trapped;
    }

    // He hopped over and over without getting anywhere.
    get blocked(): boolean {
        return this.#hops >= MAX_HOPS;
    }

    // The world says whether a piece holds him up from under, after each step, and whether he is
    // `trapped` there: he doesn't fit, or has no way down.
    support(on: boolean, trapped = false): void {
        this.#supported = on;
        this.#trapped = trapped;
    }

    // On: the loose pieces stop colliding with him (the ground, the pinned pieces and the bombs
    // still do). Off: they collide again once `rejoin` finds him clear of them.
    passThrough(on: boolean): void {
        if (on) {
            this.#through = 'on';
            this.#filter();
        } else if (this.#through === 'on') {
            this.#through = 'ending';
        }
    }

    // Before the engine's step: gives the loose pieces their collisions back (the pinned ones too,
    // when he was passing through them, or flew), unless he overlaps one, which the solver would push out
    // of him in a single step. `overlaps` is told whether the pinned pieces count: not while he hangs,
    // in front of them.
    rejoin(overlaps: (pinned: boolean) => boolean): void {
        if (
            !this.#away &&
            this.#through === 'ending' &&
            (!this.#aloft || this.#walled || this.#hanging || this.grounded) &&
            !overlaps(!this.#hanging && (this.#walled || this.#aloft))
        ) {
            this.#through = 'off';
            this.#aloft &&= this.#hanging;
            this.#filter();
        }
    }

    // Before `rejoin`. The ceiling and the side walls close on him while `wanted` (zero gravity),
    // but only once he is `inside`: closed on a body past them, they would throw it about.
    closeIn(wanted: boolean, inside: boolean): void {
        const walled = wanted && (this.#walled || inside);
        if (walled !== this.#walled) {
            this.#walled = walled;
            this.#filter();
        }
    }

    #filter(): void {
        this.body.collisionFilter = this.#away
            ? monkeyAwayFilter()
            : this.#aloft && this.#through !== 'off'
              ? monkeyFlyingFilter()
              : this.#through !== 'off'
                ? monkeyPassingFilter(this.#walled)
                : monkeyFilter(this.#walled);
    }

    // Walks to `x` at `speed`, in pixels per step. In zero gravity he swims to the point
    // (`x`, `y`), or to `x` at his height without a `y`; under gravity `y` is ignored.
    goTo(x: number, speed: number, y?: number): void {
        this.#goal = { x, y, speed };
        const at = this.body.position;
        this.#facing = x > at.x ? 1 : -1;
        this.#nearest = Math.hypot(x - at.x, (y ?? at.y) - at.y);
        this.#direction = Math.sign(x - at.x);
        this.#reach = this.#direction * at.x;
        this.#startOver();
    }

    // Flies towards a point, faster and faster, wherever it moves to with each call. Nothing but the
    // ground stops him, until he is back on it after `passThrough(false)`.
    fly(to: Point): void {
        if (this.#flight) {
            this.#flight.to = to;
            return;
        }
        this.#goal = undefined;
        this.#hanging = false;
        this.#tumbling = false;
        this.#flight = { to, speed: TAKE_OFF };
        this.#aloft = true;
        this.passThrough(true);
    }

    // Held by the page with no way down, he drops to the floor in front of it, until `rejoin` finds him
    // there.
    stepInFront(): void {
        this.#aloft = true;
        if (this.#through === 'off') {
            this.#through = 'ending';
        }
        this.#filter();
    }

    // His hands have closed on an edge, or opened: he falls from there in front of the page, as he hung,
    // unless the visitor has him or threw him.
    hang(on: boolean, inFront = true): void {
        this.#hanging = on;
        this.stepInFront();
        this.#aloft = inFront;
    }

    // Puts him in the background, still, his soles at a point of the page and this big.
    recede(soles: Point, size: number): void {
        if (!this.#away) {
            this.placeAt(this.position);
            this.#away = true;
            // Where he stood still says nothing of where he will come out.
            this.#stay.forget();
            Body.setStatic(this.body, true);
            this.#filter();
        }
        this.#size = size;
        Body.setPosition(this.body, {
            x: soles.x,
            y: soles.y - (MONKEY_HEIGHT / 2) * size,
        });
    }

    // Back in the page's own plane where he is, in front of it all until he is on the floor.
    comeForward(): void {
        if (this.#away) {
            this.#away = false;
            Body.setStatic(this.body, false);
            Body.setVelocity(this.body, { x: 0, y: 0 });
            this.stepInFront();
        }
    }

    // Broke a piece in flight: he keeps this share of his speed, and gathers it again.
    slow(share: number): void {
        if (this.#flight) {
            this.#flight.speed *= share;
        }
    }

    // Puts him upright and still at a point, as if he had just arrived there.
    placeAt(at: Point): void {
        this.comeForward();
        this.halt();
        Body.setPosition(this.body, at);
        Body.setVelocity(this.body, { x: 0, y: 0 });
        Body.setAngle(this.body, 0);
        Body.setAngularVelocity(this.body, 0);
    }

    // Jumps: leaves his feet at this speed, in pixels per step, no longer walking anywhere.
    launch(vx: number, vy: number): void {
        this.#goal = undefined;
        this.#leaping = true;
        Body.setVelocity(this.body, { x: vx, y: vy });
    }

    // Something other than his legs threw him (a blast, the visitor's hand): that is no leap of
    // his, so he tumbles if it is fast and his landing is a fall.
    struck(): void {
        if (this.#hanging) {
            this.hang(false);
        }
        this.#leaping = false;
        this.#flight = undefined;
    }

    // Stops walking, or flying, where he is.
    halt(): void {
        const y = this.#flight ? 0 : this.body.velocity.y;
        this.#flight = undefined;
        this.#goal = undefined;
        this.#startOver();
        Body.setVelocity(this.body, { x: 0, y });
    }

    // Before the engine's step. Held by the visitor, or by an edge, he is the spring's to move.
    // `weightless` is zero gravity, which the world says each step.
    beforeStep(inHand: boolean, weightless = false): void {
        if (this.#away) {
            return;
        }
        const held = inHand || this.#hanging;
        this.#size = Math.min(1, this.#size + GROWTH);
        if (held || weightless) {
            this.#stay.forget();
        } else {
            this.#stay.at(this.body.position);
        }
        this.#getOut(held || weightless);
        if (held) {
            return;
        }
        if (this.#flight) {
            this.#soar(this.#flight);
            return;
        }
        const grounded = this.grounded;
        // Upright on his feet again: quickly once they touch, slowly while he falls. The whole turns he
        // made in the hand don't count, or he would spin them back.
        const lean = tilt(this.body.angle);
        if (grounded) {
            Body.setAngle(this.body, lean * 0.8);
            Body.setAngularVelocity(this.body, this.body.angularVelocity * 0.7);
        } else {
            Body.setAngle(this.body, lean * 0.97);
        }
        const goal = this.#goal;
        if (!goal) {
            return;
        }
        this.#face(goal.x - this.body.position.x);
        if (weightless) {
            this.#swim(goal);
            return;
        }
        if (grounded) {
            this.#walk(goal);
        } else {
            this.#fallTo(goal);
        }
    }

    // After it: the landing, if he just touched down from a fall.
    afterStep(inHand: boolean): Landing | undefined {
        const held = inHand || this.#hanging;
        if (!held && !this.grounded) {
            this.#standing = 0;
            this.#tumbling ||=
                !this.#leaping && this.body.speed >= TUMBLE_SPEED;
            this.#airSteps++;
            this.#fall = Math.max(this.#fall, this.body.velocity.y);
            return undefined;
        }
        const landed =
            !held && this.#airSteps >= MIN_AIR_STEPS
                ? { speed: this.#fall }
                : undefined;
        this.#airSteps = 0;
        this.#fall = 0;
        this.#leaping = false;
        this.#standing++;
        this.#tumbling &&= !held && this.#standing < SETTLE_STEPS;
        return landed;
    }

    // Held by the page where he can't stay, going somewhere or not, he leaves by the front.
    #getOut(afloat: boolean): void {
        const misplaced = this.#supported
            ? this.#trapped
            : !this.onFloor && this.body.speed < HANGING;
        this.#misplaced = misplaced && !afloat ? this.#misplaced + 1 : 0;
        if (
            this.#misplaced >= (this.#supported ? TRAPPED_STEPS : HANGING_STEPS)
        ) {
            this.stepInFront();
        }
    }

    #face(dx: number): void {
        if (dx > ARRIVED) {
            this.#facing = 1;
        } else if (dx < -ARRIVED) {
            this.#facing = -1;
        }
    }

    // Straight at the point, never past it. A flight is a leap of his: the drop that follows is
    // neither a tumble nor a fall to be hurt by.
    #soar(flight: Flight): void {
        const { x, y } = this.body.position;
        const dx = flight.to.x - x;
        const dy = Math.min(flight.to.y, this.#floor - MONKEY_HEIGHT / 2) - y;
        const part = Math.min(1, flight.speed / Math.hypot(dx, dy));
        this.#leaping = true;
        this.#face(dx);
        Body.setVelocity(this.body, { x: dx * part, y: dy * part });
        flight.speed += flight.speed < FULL_SPEED ? ACCELERATION : GAIN;
        // The art flies level, the way he faces: the body adds the climb or the dive.
        const climb = this.#facing * Math.atan2(dy, Math.abs(dx));
        Body.setAngularVelocity(this.body, 0);
        Body.setAngle(
            this.body,
            this.body.angle + (climb - this.body.angle) * TURN,
        );
    }

    #swim(goal: Goal): void {
        const { x, y } = this.body.position;
        const dx = goal.x - x;
        const dy = (goal.y ?? y) - y;
        const distance = Math.hypot(dx, dy);
        const speed = goal.speed * SWIM;
        // Faster than he ever walks (a blast, the hand): he is carried until air friction slows him.
        if (this.body.speed > goal.speed) {
            this.#flung = true;
            return;
        }
        if (distance <= ARRIVED) {
            this.#goal = undefined;
            Body.setVelocity(this.body, { x: 0, y: 0 });
            return;
        }
        if (this.#flung) {
            this.#flung = false;
            this.#nearest = distance;
            this.#startOver();
        }
        Body.setVelocity(this.body, {
            x: (dx / distance) * speed,
            y: (dy / distance) * speed,
        });
        if (distance <= this.#nearest - NO_PROGRESS) {
            this.#nearest = distance;
            this.#startOver();
        } else {
            // Nothing to hop from in the air: it only counts, until he is blocked.
            this.#mustHop();
        }
    }

    // In the air his legs don't steer: over the spot he goes to, he drops straight, or he would land
    // past it and turn back. Faster than he walks, something threw him.
    #fallTo({ x, speed }: Goal): void {
        const { position, velocity } = this.body;
        if (
            Math.abs(x - position.x) <= ARRIVED &&
            Math.abs(velocity.x) <= speed
        ) {
            Body.setVelocity(this.body, { x: 0, y: velocity.y });
        }
    }

    #walk(goal: Goal): void {
        const { x } = this.body.position;
        const distance = goal.x - x;
        if (Math.abs(distance) <= ARRIVED) {
            // He walks to points on the ground: over it, he has yet to come down.
            if (this.onFloor) {
                this.#goal = undefined;
            } else {
                this.stepInFront();
            }
            Body.setVelocity(this.body, { x: 0, y: this.body.velocity.y });
            return;
        }
        const direction = Math.sign(distance);
        const reach = direction * x;
        let { y } = this.body.velocity;
        if (
            // Pushed past the goal, he goes a new way, which starts from here.
            direction !== this.#direction ||
            // Only getting further than before is progress: against an obstacle he is pushed back and
            // forth by as much as he gains.
            reach >= this.#reach + NO_PROGRESS
        ) {
            this.#direction = direction;
            this.#reach = reach;
            this.#startOver();
        } else if (!this.#aloft && this.#mustHop()) {
            if (this.#soles >= this.#floor - LOW) {
                y = HOP;
            } else {
                this.stepInFront();
            }
        }
        Body.setVelocity(this.body, { x: direction * goal.speed, y });
    }

    #startOver(): void {
        this.#stuck = 0;
        this.#hops = 0;
    }

    // Counts a step that got him nowhere: true, and one hop more, once there are enough in a row.
    #mustHop(): boolean {
        if (++this.#stuck <= STUCK_STEPS) {
            return false;
        }
        this.#stuck = 0;
        this.#hops++;
        return true;
    }
}
