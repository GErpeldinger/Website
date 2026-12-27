import type { ContextSource } from '../brain/behaviour';
import type { EventBus } from '../events/event_bus';
import type { GameEvents } from '../events/game_events';

declare module '../brain/behaviour' {
    interface ContextFields {
        // For each of the monkey's behaviours that has started, how many pieces the visitor caught in
        // the air since it last did.
        readonly caughtSince: Readonly<Record<string, number>>;
    }
}

export interface Catches {
    source: ContextSource;
    stop: () => void;
}

// How often the visitor plays that game, for a behaviour to tire of it.
export const catches = (events: EventBus<GameEvents>): Catches => {
    let caught = 0;
    const startedAt = new Map<string, number>();
    const off = [
        events.on('item.caught', () => {
            caught++;
        }),
        events.on('behaviour.started', ({ actor, id, resumed }) => {
            if (actor === 'monkey' && !resumed) {
                startedAt.set(id, caught);
            }
        }),
    ];
    return {
        source: () => ({
            caughtSince: Object.fromEntries(
                [...startedAt].map(([id, before]) => [id, caught - before]),
            ),
        }),
        stop: (): void => {
            for (const unsubscribe of off) {
                unsubscribe();
            }
        },
    };
};
