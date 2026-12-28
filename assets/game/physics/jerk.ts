// The pointer moves once a frame, which takes one, two or three steps: over this many, it has moved as many
// times as it should.
const LEAST = 3;
// Still for longer, it starts again.
const REST = 6;

interface Move {
    at: number;
    pull: number;
}

// How fast the visitor pulls away, in pixels per step, whatever the frames.
export class Jerk {
    #step = 0;
    // Where it was each time it moved, after where it started from.
    #moves: Move[] = [{ at: 0, pull: 0 }];

    // At each step, how far it has gone: how fast it got there, or 0 if it has not moved.
    at(pull: number): number {
        const at = ++this.#step;
        const [start, first] = this.#moves;
        const last = this.#moves.at(-1);
        if (!start || !last || pull === last.pull) {
            return 0;
        }
        if (!first || at - last.at > REST) {
            this.#moves = [{ at: at - LEAST, pull: last.pull }];
        } else if (this.#moves.length === 2) {
            // The first move took as long as the second.
            start.at = 2 * first.at - at;
        }
        const from =
            this.#moves.findLast((move) => at - move.at >= LEAST) ??
            this.#moves[0] ??
            last;
        this.#moves.push({ at, pull });
        return (pull - from.pull) / (at - from.at);
    }
}
