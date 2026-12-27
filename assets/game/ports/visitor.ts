import type { ContextSource } from '../brain/behaviour';
import type { EventBus } from '../events/event_bus';
import type { GameEvents } from '../events/game_events';

declare module '../brain/behaviour' {
    interface ContextFields {
        // The visitor's silence was told (`visitor.idle`), and he has touched nothing since. For what
        // waits its turn: the event says it only once.
        readonly visitorIdle: boolean;
    }
}

export interface VisitorPresence {
    source: ContextSource;
    // A press or a key: he is back.
    touch: () => void;
    stop: () => void;
}

export const visitorPresence = (
    events: EventBus<GameEvents>,
): VisitorPresence => {
    let idle = false;
    return {
        source: () => ({ visitorIdle: idle }),
        touch: (): void => {
            idle = false;
        },
        stop: events.on('visitor.idle', () => {
            idle = true;
        }),
    };
};
