import {
    visitorActionNames,
    type VisitorAction,
} from '../game/ports/visitor_actions';
import type { Counts } from './totals';

// One action's number.
class Counter {
    // The highest total the server gave: totals only grow, and may come in the wrong order.
    #known: number | undefined;
    // What the total comes to once the reports in flight are counted, whatever the others did.
    #floor = 0;
    #inFlight = 0;
    #unsent = 0;

    get shown(): number | undefined {
        return this.#known === undefined
            ? undefined
            : this.#reached() + this.#unsent;
    }

    did(): void {
        this.#unsent += 1;
    }

    sent(count: number): void {
        this.#floor = this.#reached() + count;
        this.#unsent -= count;
        this.#inFlight += 1;
    }

    hear(total: number): void {
        this.#known = Math.max(this.#known ?? 0, total);
    }

    settle(count: number, counted: boolean): void {
        if (!counted) {
            this.#floor -= count;
        }
        this.#inFlight -= 1;
        if (this.#inFlight === 0) {
            this.#floor = 0;
        }
    }

    // A total heard while a report is in flight may hold it or not: it is never added to it.
    #reached(): number {
        return Math.max(this.#known ?? 0, this.#floor);
    }
}

// The numbers to show: the server's, with what the visitor did on top from the moment he does it.
// `change` is given all of them each time one may have moved.
export class Tally {
    readonly #counters = new Map<VisitorAction, Counter>(
        visitorActionNames.map((name) => [name, new Counter()]),
    );
    readonly #change: (shown: Counts) => void;

    constructor(change: (shown: Counts) => void) {
        this.#change = change;
    }

    did(action: VisitorAction): void {
        this.#counters.get(action)?.did();
        this.#tell();
    }

    // These leave in a report. The numbers stay as they are.
    sent(report: Counts): void {
        this.#each(report, (counter, count) => {
            counter.sent(count);
        });
    }

    // The report is answered: with the totals, or with none when it was refused or lost.
    settle(report: Counts, totals: Counts): void {
        this.#each(report, (counter, count, action) => {
            counter.settle(count, totals[action] !== undefined);
        });
        this.hear(totals);
    }

    hear(totals: Counts): void {
        this.#each(totals, (counter, total) => {
            counter.hear(total);
        });
        this.#tell();
    }

    #each(
        counts: Counts,
        then: (counter: Counter, count: number, action: VisitorAction) => void,
    ): void {
        for (const [action, counter] of this.#counters) {
            const count = counts[action];
            if (count !== undefined) {
                then(counter, count, action);
            }
        }
    }

    #tell(): void {
        const shown: Counts = {};
        for (const [action, counter] of this.#counters) {
            if (counter.shown !== undefined) {
                shown[action] = counter.shown;
            }
        }
        this.#change(shown);
    }
}
