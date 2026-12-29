import type { ClockView } from '../clock/clock';
import type { EventBus } from '../events/event_bus';
import type { ExitSide, GameEvents } from '../events/game_events';
import { LEFT_AFTER, WITHHELD_AFTER } from './rules';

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

export interface Astray {
    // The side of the page he is out by.
    left: () => ExitSide | undefined;
    // His cigarette is out of his reach.
    denied: () => boolean;
}

// The monkey out of the page, and his cigarette out of his reach.
export const watchHim = (
    clock: ClockView,
    events: EventBus<GameEvents>,
    { left, denied }: Astray,
): Watch[] => [
    new Watch(clock, LEFT_AFTER, () => {
        const side = left();
        return (
            side &&
            ((): void => {
                events.emit('monkey.left', { side });
            })
        );
    }),
    new Watch(clock, WITHHELD_AFTER, () =>
        denied()
            ? (): void => {
                  events.emit('cig.withheld', undefined);
              }
            : undefined,
    ),
];
