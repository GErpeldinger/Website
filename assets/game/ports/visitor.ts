import type { ClockView } from '../clock/clock';
import type { EventBus } from '../events/event_bus';
import type { GameEvents } from '../events/game_events';
import type { Listening } from './listening';

declare module '../brain/behaviour' {
    interface ContextFields {
        // The visitor's silence was told (`visitor.idle`), and he has touched nothing since. For what
        // waits its turn: the event doesn't say it again for that.
        readonly visitorIdle: boolean;
        // How long he has touched nothing, or has been there if he never has, in ms of game time.
        readonly quietFor: number;
    }
}

export interface VisitorPresence extends Listening {
    // A press or a key: he is back.
    readonly touch: () => void;
}

export const visitorPresence = (
    events: EventBus<GameEvents>,
    clock: Pick<ClockView, 'now'>,
): VisitorPresence => {
    let idle = false;
    let touched = clock.now();
    return {
        source: () => ({ visitorIdle: idle, quietFor: clock.now() - touched }),
        touch: (): void => {
            idle = false;
            touched = clock.now();
        },
        stop: events.on('visitor.idle', () => {
            idle = true;
        }),
    };
};
