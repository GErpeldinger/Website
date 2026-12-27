import type { VisitorAction } from '../game/ports/visitor_actions';
import type { Counts } from './totals';

// How long the first action waits for others, in ms: a visitor on a spree costs one request in 3 s.
const WINDOW = 3000;

// Groups what the visitor does into one count of each action.
export class Batch {
    readonly #send: (counts: Counts) => void;
    #counts: Counts = {};
    #due: ReturnType<typeof setTimeout> | undefined;

    constructor(send: (counts: Counts) => void) {
        this.#send = send;
    }

    add(action: VisitorAction): void {
        this.#counts[action] = (this.#counts[action] ?? 0) + 1;
        this.#due ??= setTimeout(() => {
            this.flush();
        }, WINDOW);
    }

    // Sends what waits, if anything does, without waiting longer.
    flush(): void {
        if (this.#due === undefined) {
            return;
        }
        clearTimeout(this.#due);
        this.#due = undefined;
        const counts = this.#counts;
        this.#counts = {};
        this.#send(counts);
    }
}
