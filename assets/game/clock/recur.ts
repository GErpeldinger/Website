import type { ClockView } from './clock';

// How long to wait before the first time, then between two, in ms of game time. Drawn for each wait.
export interface Waits {
    first: () => number;
    every: () => number;
}

// Runs the callback once the first wait is over, then again and again. A clock that jumps ahead owes one
// time, not each it missed. Returns what ends it.
export const recur = (
    clock: ClockView,
    { first, every }: Waits,
    callback: () => void,
): (() => void) => {
    let cancel: () => void;
    const wait = (ms: number): void => {
        cancel = clock.after(ms, () => {
            wait(every());
            callback();
        });
    };
    wait(first());
    return () => {
        cancel();
    };
};
