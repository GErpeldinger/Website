import type { ExitSide, Point } from '../events/game_events';
import { MONKEY_HEIGHT, MONKEY_WIDTH, scaleOf, type Bounds } from './bodies';

// The physics feel, from the prototype. Speeds are in pixels per 60 Hz step, Matter's own unit. The lengths of the
// monkey's are in his own px.

// How long, in ms of game time, the monkey stays out of the page before he is said to have left.
export const LEFT_AFTER = 1500;

// How long, in ms of game time, his cigarette stays out of his reach, in the visitor's hand or on a
// piece, before he is said to be denied it.
export const WITHHELD_AFTER = 8000;

// How far over his standing head he can take the cigarette: his highest jump from the floor, plus
// the snatch's 30 px. Measured in the world, in the test of `search/jump.ts`.
export const JUMP_REACH = 285;

// Held at `y`, the cigarette is higher than any jump of his from the floor.
export const outOfJump = (y: number, bounds: Bounds): boolean =>
    y < bounds.floor - (MONKEY_HEIGHT + JUMP_REACH) * scaleOf(bounds);

// How far over his standing head his hand takes it: the snatch's.
const ARM_REACH = 30;

// At `y`, it is higher than he takes it from the floor without a jump.
export const outOfArm = (y: number, bounds: Bounds): boolean =>
    y < bounds.floor - (MONKEY_HEIGHT + ARM_REACH) * scaleOf(bounds);

// The side the monkey is out of the page by. By a side, while any of him is inside, he is not: one set
// down on the edge is no exit. By the top, once his head and half of his body are: nothing brings him
// down from a piece that high. A side wins over the top, as he falls past the end of the floor.
export const exitSide = (
    { x, y }: Point,
    bounds: Bounds,
): ExitSide | undefined => {
    const half = (MONKEY_WIDTH / 2) * scaleOf(bounds);
    if (x < -half) {
        return 'left';
    }
    if (x > bounds.width + half) {
        return 'right';
    }
    return y < 0 ? 'top' : undefined;
};

// A collision this hard is worth an event (a reaction, a sound).
export const isHardHit = (relativeSpeed: number): boolean => relativeSpeed >= 7;

// A hit on the monkey is worth an event from the same speed; the floor or a pinned piece, which
// he falls onto, only from a fall that is hard for his size: `spring` times the speed.
export const hurtsMonkey = (
    relativeSpeed: number,
    againstSolid: boolean,
    spring: number,
): boolean =>
    againstSolid ? relativeSpeed >= 10 * spring : isHardHit(relativeSpeed);

// He gets over what is no higher than this over his soles, in his own px, with a hop.
export const LOW = 20;

// On his feet: not falling or rising, and either his soles are within 6 px of the floor or
// something holds him up from under (a piece), which the world says.
export const isGrounded = (
    velocityY: number,
    soles: number,
    floor: number,
    supported: boolean,
): boolean => Math.abs(velocityY) < 0.8 && (soles >= floor - 6 || supported);

// On his legs he goes no faster than `top`, along or down, and leaves the ground at `hop`: past them, a fall or
// what knocks him moves him.
export const isStride = ({ x, y }: Point, top: number, hop: number): boolean =>
    Math.abs(x) <= top && y <= top && y >= hop;

// A contact holds him up when it pushes mostly upward (the contact normal is steeper than 45
// degrees) and the other body is below his centre: a piece he stands on, not one he bumps his
// head on or leans against.
export const holdsUp = (
    normalY: number,
    otherY: number,
    monkeyY: number,
): boolean => Math.abs(normalY) > 0.7 && otherY > monkeyY;

// Let go at this speed, a piece was thrown rather than put down.
export const isThrow = (releaseSpeed: number): boolean => releaseSpeed >= 4;

// Let go of slower than this near something to hold, he catches it: at the end of a long drag, a visitor's
// hand still goes at 12.
export const canCatch = (releaseSpeed: number): boolean => releaseSpeed < 13;

// Below both limits a body counts as still. Resting on the floor leaves a tiny jitter.
export const isCalm = (speed: number, angularSpeed: number): boolean =>
    speed < 0.2 && angularSpeed < 0.02;

// Counts the steps in a row where nothing moved. A body at the top of a throw is still for one
// step only, so the world counts as at rest after a run of them.
export class Stillness {
    readonly #required: number;
    #calmSteps: number;

    // Starts satisfied: a page nobody touched needs no frame.
    constructor(required: number) {
        this.#required = required;
        this.#calmSteps = required;
    }

    get holds(): boolean {
        return this.#calmSteps >= this.#required;
    }

    observe(calm: boolean): void {
        this.#calmSteps = calm ? this.#calmSteps + 1 : 0;
    }

    // A body was moved outside a step: wait for it to settle.
    disturb(): void {
        this.#calmSteps = 0;
    }
}

// A bomb reaches 30% of the page width, within 220 and 340 px.
export const blastRadius = (pageWidth: number): number =>
    Math.max(220, Math.min(340, pageWidth * 0.3));

// A piece whose lowest point is this near the floor lies on it, not on others.
const ON_FLOOR = 8;
export const isOnFloor = (bottom: number, floor: number): boolean =>
    floor - bottom <= ON_FLOOR;
