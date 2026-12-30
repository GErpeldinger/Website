import type { Edges } from './edges';

// The springs are followed by steps of at most this long, and a late frame isn't caught up, in ms.
const STEP = 4;
const LATEST = 60;
// Under 1, they go a little past their end.
const DAMPING = 0.8;
// Near enough and slow enough to stop, in px and in px per second.
const NEAR = 0.05;
const SLOW = 1;

type Four = [number, number, number, number];
// Which of two places is further out of the card: the lower one for its left edge, the higher one for its right.
type Further = (one: number, other: number) => number;

// Four springs, one for each edge of the cards: told to go elsewhere on their way, they keep their speed.
export class Springs {
    #at: Four;
    #speeds: Four = [0, 0, 0, 0];

    constructor(at: Edges) {
        this.#at = [...at];
    }

    get at(): Edges {
        return this.#at;
    }

    // `paces` is how fast each one goes, in radians per second.
    move(to: Edges, paces: Edges, ms: number): void {
        const all = Math.min(ms, LATEST);
        const steps = Math.ceil(all / STEP);
        const seconds = all / steps / 1000;
        for (let step = 0; step < steps; step++) {
            this.#speeds = this.#speeds.map(
                (speed, k) =>
                    speed +
                    ((paces[k] ?? 0) ** 2 * this.#off(k, to) -
                        2 * DAMPING * (paces[k] ?? 0) * speed) *
                        seconds,
            ) as Four;
            this.#at = this.#at.map(
                (at, k) => at + (this.#speeds[k] ?? 0) * seconds,
            ) as Four;
        }
    }

    // There at once.
    jump(to: Edges): void {
        this.#at = [...to];
        this.#speeds = [0, 0, 0, 0];
    }

    // The card between this edge and the next is under the pointer, and stays there: closing, it turns round
    // at once. An edge is not held past where it goes, nor by a pointer that is out of there.
    keep(card: number, pointer: number, to: Edges): void {
        const [from, end] = [to[card] ?? 0, to[card + 1] ?? 0];
        if (pointer >= from && pointer <= end) {
            this.#hold(card, Math.max(pointer - 1, from), Math.min);
            this.#hold(card + 1, Math.min(pointer + 1, end), Math.max);
        }
    }

    #hold(edge: number, least: number, further: Further): void {
        const at = this.#at[edge] ?? 0;
        const held = further(at, least);
        if (held !== at) {
            this.#at[edge] = held;
            this.#speeds[edge] = further(0, this.#speeds[edge] ?? 0);
        }
    }

    isAt(to: Edges): boolean {
        return this.#speeds.every(
            (speed, k) =>
                Math.abs(speed) < SLOW && Math.abs(this.#off(k, to)) < NEAR,
        );
    }

    #off(edge: number, to: Edges): number {
        return (to[edge] ?? 0) - (this.#at[edge] ?? 0);
    }
}
