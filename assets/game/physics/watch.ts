import type { ClockView } from '../clock/clock';

// Waits for something to have lasted `delay` ms of game time, then says so, and again after each
// such delay while it lasts. The clock runs the wait, so the sleeping loop wakes for it.
export class Watch {
    readonly #clock: ClockView;
    readonly #delay: number;
    readonly #look: () => (() => void) | undefined;
    #cancel: (() => void) | undefined;

    // `look` gives back what says it, or undefined while there is nothing to say.
    constructor(
        clock: ClockView,
        delay: number,
        look: () => (() => void) | undefined,
    ) {
        this.#clock = clock;
        this.#delay = delay;
        this.#look = look;
    }

    // After each step: starts the wait, or drops it once there is nothing to say.
    step(): void {
        if (!this.#look()) {
            this.stop();
            return;
        }
        this.#cancel ??= this.#clock.after(this.#delay, () => {
            // The next step starts the wait again if it still lasts: whoever heard it may have
            // been busy.
            this.#cancel = undefined;
            this.#look()?.();
        });
    }

    stop(): void {
        this.#cancel?.();
        this.#cancel = undefined;
    }
}
