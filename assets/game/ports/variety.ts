import type { ContextSource } from '../brain/behaviour';
import type { EventBus } from '../events/event_bus';
import type { GameEvents } from '../events/game_events';

declare module '../brain/behaviour' {
    interface ContextFields {
        // Drawn once per page, in [0, 1): with a turn, it says what comes up.
        readonly seed: number;
        // How many times each of the monkey's behaviours has started, the running ones included. One
        // that resumes has not started again.
        readonly starts: Readonly<Record<string, number>>;
    }
}

export interface Variety {
    source: ContextSource;
    stop: () => void;
}

// What a behaviour needs to vary from one time to the next without remembering anything.
export const variety = (
    events: EventBus<GameEvents>,
    random: () => number,
): Variety => {
    const seed = random();
    const starts: Record<string, number> = {};
    return {
        source: () => ({ seed, starts: { ...starts } }),
        stop: events.on('behaviour.started', ({ actor, id, resumed }) => {
            if (actor === 'monkey' && !resumed) {
                starts[id] = (starts[id] ?? 0) + 1;
            }
        }),
    };
};
