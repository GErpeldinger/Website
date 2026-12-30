import type { Point } from '../events/game_events';

// A step that moves him less than this, on the page, is no progress. After this many in a row he hops.
const LEAST = 0.5;
const STUCK_STEPS = 22;
// Hops in a row that got him nowhere: the way is blocked.
const MAX_HOPS = 3;

// How far he has got on his way to a point.
export class Progress {
    // The way he is going, and the furthest he has got that way (x, or its opposite going left).
    #direction = 0;
    #reach = 0;
    // In zero gravity the goal is a point in the air: the nearest he has been to it.
    #nearest = Infinity;
    #stuck = 0;
    #hops = 0;

    // He hopped over and over without getting anywhere.
    get isBlocked(): boolean {
        return this.#hops >= MAX_HOPS;
    }

    // From there to `x`, `far` from him.
    start(from: Point, x: number, far: number): void {
        this.#direction = Math.sign(x - from.x);
        this.#reach = this.#direction * from.x;
        this.startFrom(far);
    }

    // As far as that from where he swims to: he was carried away.
    startFrom(far: number): void {
        this.#nearest = far;
        this.startOver();
    }

    // His steps count from here.
    startOver(): void {
        this.#stuck = 0;
        this.#hops = 0;
    }

    // Swims, as far as that from his point. Nothing to hop from in the air: it only counts, until he is blocked.
    swim(far: number): void {
        if (far <= this.#nearest - LEAST) {
            this.startFrom(far);
        } else {
            this.#mustHop();
        }
    }

    // Walks that way, at `x`. True when he has to hop.
    walk(direction: number, x: number): boolean {
        const reach = direction * x;
        if (
            // Pushed past the goal, he goes a new way, which starts from here.
            direction !== this.#direction ||
            // Only getting further than before is progress: against an obstacle he is pushed back and
            // forth by as much as he gains.
            reach >= this.#reach + LEAST
        ) {
            this.#direction = direction;
            this.#reach = reach;
            this.startOver();
            return false;
        }
        return this.#mustHop();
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
