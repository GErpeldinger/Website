import type { Point } from '../events/game_events';

const WITHIN = 4;

// Counts the steps a body stays near one spot, wherever that is.
export class Stay {
    #spot: Point | undefined;
    #steps = 0;

    get steps(): number {
        return this.#steps;
    }

    // Where it is at this step.
    at({ x, y }: Point): void {
        if (
            this.#spot &&
            Math.hypot(x - this.#spot.x, y - this.#spot.y) <= WITHIN
        ) {
            this.#steps++;
        } else {
            this.#spot = { x, y };
            this.#steps = 0;
        }
    }

    forget(): void {
        this.#spot = undefined;
        this.#steps = 0;
    }
}
