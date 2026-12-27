import type { ContextSource } from '../brain/behaviour';

// A context source that hears the bus to know what it says, until it is stopped.
export interface Listening {
    readonly source: ContextSource;
    readonly stop: () => void;
}

// One function that ends several subscriptions.
export const stopAll = (stops: readonly (() => void)[]) => (): void => {
    for (const stop of stops) {
        stop();
    }
};
