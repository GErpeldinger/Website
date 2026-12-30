import { Body, Composite, Constraint } from 'matter-js';
import type { Point } from '../events/game_events';
import type { Bounds } from './bodies';
import { capSpeed } from './motion';
import { isThrow, type Stillness } from './rules';

// What the hand names the monkey by: the pieces are numbered from 0.
export const MONKEY = -1;
// ... and the dropped cigarette.
export const CIGARETTE = -2;
// ... and the one he has, in his mouth or his hand.
export const SMOKED = -3;

// Something the hand can hold.
export interface Holdable {
    id: number;
    body: Body;
    // The fastest it is thrown, in pixels per step.
    maxThrow: number;
    // Hears how fast it was let go, and whether that makes it a throw or a drop.
    released: (speed: number, thrown: boolean) => void;
}

export interface HandOptions {
    bounds: Bounds;
    // Where the hand's spring goes.
    space: Composite;
    still: Pick<Stillness, 'disturb'>;
}

// The visitor's hand: it holds one thing at a time, by a spring. Who gives it something decides
// whether it can be taken, and says so.
export class Hand {
    readonly #options: HandOptions;
    #held: { it: Holdable; spring: Constraint } | undefined;

    constructor(options: HandOptions) {
        this.#options = options;
    }

    get holding(): boolean {
        return this.#held !== undefined;
    }

    holds(id: number): boolean {
        return this.#held?.it.id === id;
    }

    // Where it pulls the middle of that, if it holds it.
    pulling(id: number): Point | undefined {
        if (this.#held?.it.id !== id) {
            return undefined;
        }
        const { pointA, pointB } = this.#held.spring;
        return { x: pointA.x - pointB.x, y: pointA.y - pointB.y };
    }

    // The body it holds, whatever that is.
    get body(): Body | undefined {
        return this.#held?.it.body;
    }

    // Takes hold of `it` at a point of the page.
    take(it: Holdable, at: Point): void {
        const { position } = it.body;
        const spring = Constraint.create({
            pointA: { x: at.x, y: at.y },
            bodyB: it.body,
            pointB: { x: at.x - position.x, y: at.y - position.y },
            stiffness: 0.14,
            damping: 0.08,
            length: 0,
        });
        Composite.add(this.#options.space, spring);
        this.#held = { it, spring };
    }

    // The pointer moved: what is held follows through the spring, so it lags and swings. The
    // pointer can leave the page; a spring aimed past a wall would pull the body through it.
    drag(to: Point): void {
        if (this.#held) {
            const { width, floor } = this.#options.bounds;
            this.#held.spring.pointA = {
                x: Math.max(0, Math.min(width, to.x)),
                y: Math.max(0, Math.min(floor, to.y)),
            };
        }
    }

    // Opens without a throw, and gives back what it held.
    open(): Holdable | undefined {
        const held = this.#held;
        if (!held) {
            return undefined;
        }
        this.#held = undefined;
        Composite.remove(this.#options.space, held.spring);
        return held.it;
    }

    // Lets go with the pointer's velocity, in pixels per step.
    release(velocity: Point): void {
        const it = this.open();
        if (!it) {
            return;
        }
        const capped = capSpeed(velocity, it.maxThrow);
        Body.setVelocity(it.body, capped);
        this.#options.still.disturb();
        const speed = Math.hypot(capped.x, capped.y);
        it.released(speed, isThrow(speed));
    }
}
