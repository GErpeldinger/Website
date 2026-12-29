import type { Point } from '../events/game_events';
import { MONKEY_HEIGHT } from './bodies';

// He takes off at this speed, in pixels per step, gains this much at each up to his full speed, then
// a little for ever: the visitor can dodge him for a while, and never outruns him. At full speed he
// breaks what he strikes (`shock.ts`), and not before.
const TAKE_OFF = 5;
const ACCELERATION = 0.6;
const FULL_SPEED = 22;
const GAIN = 0.04;
// How much of the way to his new tilt he turns at each step.
const TURN = 0.2;

// How he leans at the next step. The art flies level, the way he faces: the body adds the climb or the dive.
export const flightLean = (
    angle: number,
    facing: -1 | 1,
    { x, y }: Point,
): number => {
    const climb = facing * Math.atan2(y, Math.abs(x));
    return angle + (climb - angle) * TURN;
};

// Super-monkey's way to a point, which may move.
export class Flight {
    to: Point;
    #speed = TAKE_OFF;

    constructor(to: Point) {
        this.to = to;
    }

    // Broke a piece: he keeps this share of his speed, and gathers it again.
    slow(share: number): void {
        this.#speed *= share;
    }

    // His velocity for the next step from `x`, `y`: straight at the point, never past it nor under the floor.
    next({ x, y }: Point, floor: number): Point {
        const dx = this.to.x - x;
        const dy = Math.min(this.to.y, floor - MONKEY_HEIGHT / 2) - y;
        const part = Math.min(1, this.#speed / Math.hypot(dx, dy));
        this.#speed += this.#speed < FULL_SPEED ? ACCELERATION : GAIN;
        return { x: dx * part, y: dy * part };
    }
}
