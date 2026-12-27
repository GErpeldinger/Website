import { Body } from 'matter-js';
import type { Point } from '../events/game_events';
import {
    MONKEY_HEIGHT,
    monkeyBody,
    monkeyFilter,
    monkeyFlyingFilter,
    monkeyPassingFilter,
} from './bodies';
import { isGrounded } from './rules';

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
const WEDGED_WITHIN = 4;
const WEDGED_STEPS = 22;
// In the air for this many steps before touching down counts as a fall.
const MIN_AIR_STEPS = 6;
// Sent flying faster than a hop, he tumbles until he has stood for this many steps.
const TUMBLE_SPEED = 10;
const SETTLE_STEPS = 10;
// His soles are on the floor, for a jump he means, within this of it.
const ON_FLOOR = 8;
// He takes off at this speed, in pixels per step, and gains this much at each: the visitor can
// dodge him for a while, and never outruns him.
const TAKE_OFF = 5;
const ACCELERATION = 0.04;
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
    // Where he has been for so many steps, wherever that is.
    #spot: Point | undefined;
    #still = 0;
    #flight: Flight | undefined;
    // In front of the page, from his take-off until he is back on the floor and clear of the pieces:
    // his drop from up there would knock a pinned one loose. In zero gravity, until he is clear.
    #aloft = false;
    // Passing through the loose pieces, or told to stop and waiting to be clear of them.
    #through: 'off' | 'on' | 'ending' = 'off';
    // The ceiling and the side walls collide with him.
    #walled = false;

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

    get speed(): number {
        return this.body.speed;
    }

    get angularSpeed(): number {
        return this.body.angularSpeed;
    }

    get grounded(): boolean {
        return isGrounded(
            this.body.velocity.y,
            this.body.position.y + MONKEY_HEIGHT / 2,
            this.#floor,
            this.#supported || this.#still >= WEDGED_STEPS,
        );
    }

    // The y of the top of his head.
    get top(): number {
        return this.body.position.y - MONKEY_HEIGHT / 2;
    }

    // His soles are at the floor (not on a piece above it), moving or not.
    get onFloor(): boolean {
        return (
            this.body.position.y + MONKEY_HEIGHT / 2 >= this.#floor - ON_FLOOR
        );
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

    // He hopped over and over without getting anywhere.
    get blocked(): boolean {
        return this.#hops >= MAX_HOPS;
    }

    // The world says whether a piece holds him up from under, after each step.
    support(on: boolean): void {
        this.#supported = on;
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
    // of him in a single step. `overlaps` is told whether the pinned pieces count.
    rejoin(overlaps: (pinned: boolean) => boolean): void {
        if (
            this.#through === 'ending' &&
            (!this.#aloft || this.#walled || this.grounded) &&
            !overlaps(this.#walled || this.#aloft)
        ) {
            this.#through = 'off';
            this.#aloft = false;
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
        this.body.collisionFilter = this.#aloft
            ? monkeyFlyingFilter()
            : this.#through !== 'off'
              ? monkeyPassingFilter(this.#walled)
              : monkeyFilter(this.#walled);
    }

    // Walks to `x` at `speed`, in pixels per step. In zero gravity he swims to the point
    // (`x`, `y`), or to `x` at his height without a `y`; under gravity `y` is ignored.
    goTo(x: number, speed: number, y?: number): void {
        this.#goal = { x, y, speed };
        this.#facing = x > this.body.position.x ? 1 : -1;
        this.#nearest = this.#distance(this.#goal);
        this.#direction = Math.sign(x - this.body.position.x);
        this.#reach = this.#direction * this.body.position.x;
        this.#stuck = 0;
        this.#hops = 0;
    }

    // Flies towards a point, faster and faster, wherever it moves to with each call. Nothing but the
    // ground stops him, until he is back on it after `passThrough(false)`.
    fly(to: Point): void {
        if (this.#flight) {
            this.#flight.to = to;
            return;
        }
        this.#goal = undefined;
        this.#tumbling = false;
        this.#flight = { to, speed: TAKE_OFF };
        this.#aloft = true;
        this.passThrough(true);
    }

    // Puts him upright and still at a point, as if he had just arrived there.
    placeAt(at: Point): void {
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
        this.#leaping = false;
        this.#flight = undefined;
    }

    // Stops walking, or flying, where he is.
    halt(): void {
        const y = this.#flight ? 0 : this.body.velocity.y;
        this.#flight = undefined;
        this.#goal = undefined;
        this.#stuck = 0;
        this.#hops = 0;
        Body.setVelocity(this.body, { x: 0, y });
    }

    // Before the engine's step. Held by the visitor he is the spring's to move. `weightless`
    // is zero gravity, which the world says each step.
    beforeStep(held: boolean, weightless = false): void {
        this.#stay(held || weightless);
        if (held) {
            return;
        }
        if (this.#flight) {
            this.#soar(this.#flight);
            return;
        }
        const grounded = this.grounded;
        // Upright on his feet again: quickly once they touch, slowly while he falls.
        if (grounded) {
            Body.setAngle(this.body, this.body.angle * 0.8);
            Body.setAngularVelocity(this.body, this.body.angularVelocity * 0.7);
        } else {
            Body.setAngle(this.body, this.body.angle * 0.97);
        }
        if (this.#goal) {
            this.#face(this.#goal.x - this.body.position.x);
        }
        if (this.#goal && weightless) {
            this.#swim(this.#goal);
        } else if (this.#goal && grounded) {
            this.#walk(this.#goal);
        }
    }

    // After it: the landing, if he just touched down from a fall.
    afterStep(held: boolean): Landing | undefined {
        const grounded = this.grounded;
        if (held) {
            this.#tumbling = false;
            this.#leaping = false;
        } else if (grounded) {
            this.#leaping = false;
            this.#standing++;
            this.#tumbling &&= this.#standing < SETTLE_STEPS;
        } else {
            this.#standing = 0;
            this.#tumbling ||=
                !this.#leaping && this.body.speed >= TUMBLE_SPEED;
        }
        if (held || grounded) {
            const landed =
                !held && this.#airSteps >= MIN_AIR_STEPS
                    ? { speed: this.#fall }
                    : undefined;
            this.#airSteps = 0;
            this.#fall = 0;
            return landed;
        }
        this.#airSteps++;
        this.#fall = Math.max(this.#fall, this.body.velocity.y);
        return undefined;
    }

    // Counts the steps he stays at one spot, except where that takes nothing to hold him up.
    #stay(afloat: boolean): void {
        const { x, y } = this.body.position;
        if (
            !afloat &&
            this.#spot &&
            Math.hypot(x - this.#spot.x, y - this.#spot.y) <= WEDGED_WITHIN
        ) {
            this.#still++;
        } else {
            this.#spot = afloat ? undefined : { x, y };
            this.#still = 0;
        }
    }

    #face(dx: number): void {
        if (dx > ARRIVED) {
            this.#facing = 1;
        } else if (dx < -ARRIVED) {
            this.#facing = -1;
        }
    }

    #distance(goal: Goal): number {
        const { x, y } = this.body.position;
        return Math.hypot(goal.x - x, (goal.y ?? y) - y);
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
        flight.speed += ACCELERATION;
        // The art flies level, the way he faces: the body adds the climb or the dive.
        const tilt = this.#facing * Math.atan2(dy, Math.abs(dx));
        Body.setAngularVelocity(this.body, 0);
        Body.setAngle(
            this.body,
            this.body.angle + (tilt - this.body.angle) * TURN,
        );
    }

    #swim(goal: Goal): void {
        const { x, y } = this.body.position;
        const dx = goal.x - x;
        const dy = (goal.y ?? y) - y;
        const distance = this.#distance(goal);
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
            this.#stuck = 0;
            this.#hops = 0;
        }
        Body.setVelocity(this.body, {
            x: (dx / distance) * speed,
            y: (dy / distance) * speed,
        });
        if (distance <= this.#nearest - NO_PROGRESS) {
            this.#nearest = distance;
            this.#stuck = 0;
            this.#hops = 0;
        } else if (++this.#stuck > STUCK_STEPS) {
            // Nothing to hop from in the air: it only counts, until he is blocked.
            this.#stuck = 0;
            this.#hops++;
        }
    }

    #walk(goal: Goal): void {
        const { x } = this.body.position;
        const distance = goal.x - x;
        if (Math.abs(distance) <= ARRIVED) {
            this.#goal = undefined;
            Body.setVelocity(this.body, { x: 0, y: this.body.velocity.y });
            return;
        }
        const direction = Math.sign(distance);
        Body.setVelocity(this.body, {
            x: direction * goal.speed,
            y: this.body.velocity.y,
        });
        const reach = direction * x;
        if (direction !== this.#direction) {
            // Pushed past the goal: a new way, which starts from here.
            this.#direction = direction;
            this.#reach = reach;
            this.#stuck = 0;
            this.#hops = 0;
        } else if (reach >= this.#reach + NO_PROGRESS) {
            // Only getting further than before is progress: against an obstacle he is pushed
            // back and forth by as much as he gains.
            this.#reach = reach;
            this.#stuck = 0;
            this.#hops = 0;
        } else if (++this.#stuck > STUCK_STEPS) {
            Body.setVelocity(this.body, {
                x: direction * goal.speed,
                y: HOP,
            });
            this.#stuck = 0;
            this.#hops++;
        }
    }
}
