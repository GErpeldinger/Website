import type { MotorRequest } from '../ports/motor';
import type { Behaviour, Trigger } from './behaviour';
import type { Playback } from './playback';

export interface Waiting<Request extends MotorRequest> {
    readonly behaviour: Behaviour<Request>;
    readonly trigger: Trigger | undefined;
}

// Whose turn it is: an interrupted activity to resume, or a waiting one to start.
export type Turn<Request extends MotorRequest> =
    | { readonly run: Playback<Request> }
    | { readonly waiting: Waiting<Request> };

// The activities that want the body: those interrupted, which resume, and those waiting their turn.
export class Backlog<Request extends MotorRequest> {
    readonly #suspended: Playback<Request>[] = [];
    readonly #waiting: Waiting<Request>[] = [];

    // The ids of the interrupted ones, the latest last.
    get suspended(): string[] {
        return this.#suspended.map(({ behaviour }) => behaviour.id);
    }

    // The ids of the waiting ones, in order.
    get waiting(): string[] {
        return this.#waiting.map(({ behaviour }) => behaviour.id);
    }

    has(id: string): boolean {
        return this.suspended.includes(id) || this.waiting.includes(id);
    }

    suspend(run: Playback<Request>): void {
        this.#suspended.push(run);
    }

    wait(waiting: Waiting<Request>): void {
        this.#waiting.push(waiting);
    }

    // A suspended activity that ended by itself, or failed: it already said it was interrupted.
    // Its generator is finished, so there is nothing to release.
    drop(run: Playback<Request>): void {
        const at = this.#suspended.indexOf(run);
        // Stryker disable next-line all: only suspended runs come here; the guard is defensive
        if (at >= 0) {
            this.#suspended.splice(at, 1);
        }
    }

    // Takes out the most important one. A waiting one that is not `willing` any more is forgotten.
    take(
        willing: (waiting: Waiting<Request>) => boolean,
    ): Turn<Request> | undefined {
        const turns = [
            // Each one interrupted a weaker one: the stack's priorities only go up.
            ...this.#suspended.map((run) => ({
                priority: run.behaviour.priority,
                run,
            })),
            ...this.#waiting.map((waiting) => ({
                priority: waiting.behaviour.priority,
                waiting,
            })),
        ].sort((a, b) => b.priority - a.priority);
        for (const turn of turns) {
            if ('run' in turn) {
                this.#suspended.splice(this.#suspended.indexOf(turn.run), 1);
                return turn;
            }
            this.#waiting.splice(this.#waiting.indexOf(turn.waiting), 1);
            if (willing(turn.waiting)) {
                return turn;
            }
        }
        return undefined;
    }

    // Forgets everyone, and gives back the interrupted ones: their generators are still open.
    clear(): Playback<Request>[] {
        this.#waiting.length = 0;
        return this.#suspended.splice(0);
    }
}
