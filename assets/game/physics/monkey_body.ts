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
import { Flight, flightLean } from './flight';
import { tilt } from './motion';
import { Progress } from './progress';
import { isGrounded, isStride, LOW } from './rules';
import { Stay } from './stay';

// Within this of the goal he has arrived, in his own px, as every length and speed here that is not said to be
// the page's.
const ARRIVED = 10;
// In zero gravity he paddles, at this much of the walk's speed: a rocket would not read as legs.
const SWIM = 0.6;
const HOP = -9;
// Under gravity, a body that stays this near one spot for this many steps is held up by something, if
// only wedged between pieces.
const WEDGED_STEPS = 22;
// Held up by nothing under him, he is jammed after this many steps: this slow, he may be at the top of a
// throw.
const HANGING_STEPS = 22;
const HANGING = 2;
// In the air for this many steps before touching down counts as a fall.
const MIN_AIR_STEPS = 6;
// Sent flying faster than a hop, he tumbles until he has stood for this many steps.
const TUMBLE_SPEED = 10;
const SETTLE_STEPS = 10;
// His soles are on the floor, for a jump he means, within this of it on the page.
const ON_FLOOR = 8;
// Out of the background, he is back to his own size at this much a step: a quarter of a second from
// the far end of the garden.
const GROWTH = 0.035;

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

// The monkey's body: a rectangle that walks by velocity (swims, in zero gravity), hops when it is stuck against
// something, stands back up after a fall, and notices when it lands. The world steps it; the Motor
// only says where to go.
export class MonkeyBody {
    readonly body: Body;
    // How many px of the page one of his own is.
    readonly scale: number;
    // The same for the speeds he leaves his feet at: the page's gravity is what it is, and he jumps as high for
    // his size.
    readonly spring: number;
    readonly #floor: number;
    #goal: Goal | undefined;
    readonly #progress = new Progress();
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
    #weightless = false;
    // What his hands are on is loose: it takes him down.
    #carried = false;
    // Up on the page with nothing under him, or unable to go on, for so many steps.
    #jammed = 0;
    readonly #stay = new Stay();
    #flight: Flight | undefined;
    // Back from the background, until he is on the floor.
    #returning = false;
    // The height he goes down from, until he has landed lower.
    #left = -Infinity;
    // Passing through the loose pieces, or told to stop and waiting to be clear of them, or to land under
    // them.
    #through: 'off' | 'on' | 'ending' | 'landing' = 'off';
    // The ceiling and the side walls collide with him.
    #walled = false;
    // By his hands, from an edge: it moves him, not his legs.
    #hanging = false;
    // In the background, where nothing reaches him and his legs are not the body's.
    #away = false;
    #size = 1;

    constructor(x: number, floor: number, scale = 1) {
        this.body = monkeyBody(x, floor, scale);
        this.#floor = floor;
        this.scale = scale;
        this.spring = Math.sqrt(scale);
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

    // How many px of the page one of his own is as he is drawn.
    get drawn(): number {
        return this.scale * this.#size;
    }

    // Within this of where he goes, on the page, he is there.
    get arrival(): number {
        return ARRIVED * this.scale;
    }

    // What his own moves count for in a shock: as much at any size. What throws him, a fall and his flight are the
    // page's (`contacts.ts`).
    get effort(): number {
        if (this.#hanging ? !this.#carried : this.#goes) {
            return this.scale;
        }
        return this.#leaping && !this.#flight ? this.spring : 1;
    }

    // No faster than he takes himself there: he swims, or he is on his legs, a hop or a step off the ground
    // included. Just let go by the hand or an edge, he has not been in the air for long either.
    get #goes(): boolean {
        const { velocity } = this.body;
        const top = this.#goal?.speed ?? -1;
        return this.#weightless
            ? Math.hypot(velocity.x, velocity.y) <= top
            : this.#airSteps < MIN_AIR_STEPS &&
                  isStride(velocity, top, HOP * this.spring);
    }

    // The y of the top of his head.
    get top(): number {
        return this.body.position.y - this.#half;
    }

    // His soles are at the floor (not on a piece above it), moving or not.
    get onFloor(): boolean {
        return this.#soles >= this.#floor - ON_FLOOR;
    }

    // Higher than what lies on the floor and he hops over.
    get isUp(): boolean {
        return this.#soles < this.#floor - LOW * this.scale;
    }

    get #soles(): number {
        return this.body.position.y + this.#half;
    }

    get #half(): number {
        return (MONKEY_HEIGHT / 2) * this.scale;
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

    // In front of the whole page: no pinned piece stops him, or holds him up. Otherwise he is only in front
    // of those he was over when it ended, until they have parted (`contacts.ts`).
    get aloft(): boolean {
        return this.#hanging || this.flying || this.#returning || this.leaving;
    }

    // Going down from where he stood: what is no more than a step under it doesn't catch him.
    get leaving(): boolean {
        return this.#soles <= this.#left + LOW * this.scale;
    }

    // The middle of the ground he takes.
    get soles(): Point {
        return { x: this.position.x, y: this.#soles };
    }

    // By his hands, from an edge.
    get hanging(): boolean {
        return this.#hanging;
    }

    // The page holds him where he can neither stay nor go on.
    get jammed(): boolean {
        return this.#jammed >= HANGING_STEPS;
    }

    // He hopped over and over without getting anywhere.
    get blocked(): boolean {
        return this.#progress.isBlocked;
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

    // Leaves what he stands on, loose or not, by the front.
    stepDown(): void {
        if (!this.grounded || !this.isUp) {
            return;
        }
        this.#left = this.#soles;
        this.#stay.forget();
        this.#passLoose();
    }

    // In front of the loose pieces, until he is off what holds him and clear of them.
    #passLoose(): void {
        if (this.#through !== 'on') {
            this.#through = 'landing';
            this.#filter();
        }
    }

    // Before the engine's step: gives the loose pieces their collisions back (the pinned ones too, in zero
    // gravity), unless he overlaps one, which the solver would push out of him in a single step.
    // `overlaps` is told whether the pinned pieces count.
    rejoin(overlaps: (pinned: boolean) => boolean): void {
        if (
            !this.#away &&
            this.#through === 'ending' &&
            !this.#returning &&
            !overlaps(this.#walled)
        ) {
            this.#through = 'off';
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
            : this.flying
              ? monkeyFlyingFilter()
              : this.#through !== 'off'
                ? monkeyPassingFilter(this.#walled)
                : monkeyFilter(this.#walled);
    }

    // Walks to `x` at `speed`, in his own px per step. In zero gravity he swims to the point
    // (`x`, `y`), or to `x` at his height without a `y`; under gravity `y` is ignored.
    goTo(x: number, speed: number, y?: number): void {
        this.#goal = { x, y, speed: speed * this.scale };
        const at = this.body.position;
        this.#facing = x > at.x ? 1 : -1;
        this.#progress.start(at, x, Math.hypot(x - at.x, (y ?? at.y) - at.y));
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
        this.#flight = new Flight(to);
        this.passThrough(true);
    }

    // His hands have closed on an edge, or opened.
    hang(on: boolean): void {
        this.#hanging = on;
        this.#clearing();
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
            y: soles.y - this.#half * size,
        });
    }

    // Back in the page's own plane where he is, in front of it all until he is on the floor, unless his hands
    // or his feet have something there.
    comeForward(falls = true): void {
        if (this.#away) {
            this.#away = false;
            Body.setStatic(this.body, false);
            Body.setVelocity(this.body, { x: 0, y: 0 });
            this.#returning = falls;
            this.#through = 'ending';
            this.#filter();
        }
    }

    // Broke a piece in flight: he keeps this share of his speed, and gathers it again.
    slow(share: number): void {
        this.#flight?.slow(share);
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

    // Jumps: leaves his feet at this speed, in his own px per step, no longer walking anywhere.
    launch(vx: number, vy: number): void {
        this.#goal = undefined;
        this.#leaping = true;
        Body.setVelocity(this.body, {
            x: vx * this.spring,
            y: vy * this.spring,
        });
    }

    // Something other than his legs threw him (a blast, the visitor's hand): that is no leap of
    // his, so he tumbles if it is fast and his landing is a fall.
    struck(): void {
        this.#left = -Infinity;
        this.#hanging = false;
        this.#leaping = false;
        this.#flight = undefined;
    }

    // Stops walking, or flying, where he is.
    halt(): void {
        const y = this.#flight ? 0 : this.body.velocity.y;
        this.#flight = undefined;
        this.#goal = undefined;
        this.#progress.startOver();
        Body.setVelocity(this.body, { x: 0, y });
    }

    // Before the engine's step. Held by the visitor, or by an edge, he is the spring's to move.
    // `weightless` is zero gravity, and `carried` a loose piece in his hands: the world says both each step.
    beforeStep(inHand: boolean, weightless = false, carried = false): void {
        this.#weightless = weightless;
        this.#carried = carried;
        if (this.#away) {
            return;
        }
        const held = inHand || this.#hanging;
        this.#size = Math.min(1, this.#size + GROWTH);
        this.#count(!held && !weightless);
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

    // For how long he has stayed there, and been held up by nothing under him: on his own, that is.
    #count(free: boolean): void {
        if (free) {
            this.#stay.at(this.body.position);
        } else {
            this.#stay.forget();
        }
        const hangs = free && !this.#supported && !this.onFloor;
        this.#jammed =
            hangs && this.body.speed < HANGING ? this.#jammed + 1 : 0;
        if (this.jammed) {
            this.#passLoose();
        }
    }

    // After it: the landing, if he just touched down from a fall.
    afterStep(inHand: boolean): Landing | undefined {
        const held = inHand || this.#hanging;
        this.#comeBack(inHand || this.#walled || this.flying);
        if (!held && !this.grounded) {
            this.#standing = 0;
            this.#tumbling ||=
                !this.#leaping && this.body.speed >= TUMBLE_SPEED * this.spring;
            this.#airSteps++;
            this.#clearing();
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

    // No longer in front of the whole page: where he is held or floats, on the floor, or down from what he
    // left. Caught on the way by a loose piece, he goes down from that one anew.
    #comeBack(free: boolean): void {
        this.#returning &&= !free && !this.onFloor;
        if (free || (this.grounded && (!this.leaving || this.#airSteps > 0))) {
            this.#left = -Infinity;
        }
    }

    // Off what he left: the loose pieces strike him again once he is clear of them.
    #clearing(): void {
        if (this.#through === 'landing') {
            this.#through = 'ending';
        }
    }

    #face(dx: number): void {
        if (dx > this.arrival) {
            this.#facing = 1;
        } else if (dx < -this.arrival) {
            this.#facing = -1;
        }
    }

    // A flight is a leap of his: the drop that follows is neither a tumble nor a fall to be hurt by.
    #soar(flight: Flight): void {
        const { angle, position } = this.body;
        this.#leaping = true;
        this.#face(flight.to.x - position.x);
        const velocity = flight.next(position, this.#floor - this.#half);
        Body.setVelocity(this.body, velocity);
        Body.setAngularVelocity(this.body, 0);
        Body.setAngle(this.body, flightLean(angle, this.#facing, velocity));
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
        if (distance <= this.arrival) {
            this.#goal = undefined;
            Body.setVelocity(this.body, { x: 0, y: 0 });
            return;
        }
        if (this.#flung) {
            this.#flung = false;
            this.#progress.startFrom(distance);
        }
        Body.setVelocity(this.body, {
            x: (dx / distance) * speed,
            y: (dy / distance) * speed,
        });
        this.#progress.swim(distance);
    }

    // In the air his legs don't steer: over the spot he goes to, he drops straight, or he would land
    // past it and turn back. Faster than he walks, something threw him.
    #fallTo({ x, speed }: Goal): void {
        const { position, velocity } = this.body;
        if (
            Math.abs(x - position.x) <= this.arrival &&
            Math.abs(velocity.x) <= speed
        ) {
            Body.setVelocity(this.body, { x: 0, y: velocity.y });
        }
    }

    #walk(goal: Goal): void {
        const { x } = this.body.position;
        const distance = goal.x - x;
        if (Math.abs(distance) <= this.arrival) {
            // He walks to points on the ground: over it, he has yet to come down (`walking.ts`).
            if (!this.isUp) {
                this.#goal = undefined;
            }
            Body.setVelocity(this.body, { x: 0, y: this.body.velocity.y });
            return;
        }
        const direction = Math.sign(distance);
        let { y } = this.body.velocity;
        if (this.#progress.walk(direction, x)) {
            // On the corner of what lies on the floor, he still gets over it.
            if (this.blocked && this.isUp) {
                this.#progress.startOver();
                this.#jammed = HANGING_STEPS;
                this.#passLoose();
            } else {
                y = HOP * this.spring;
            }
        }
        Body.setVelocity(this.body, { x: direction * goal.speed, y });
    }
}
