import type { EventBus } from '../events/event_bus';
import type { GameEvents } from '../events/game_events';
import { stopAll, type Listening } from './listening';

declare module '../brain/behaviour' {
    interface ContextFields {
        // The director wished for it: he misses every throw he can.
        readonly missesAll: boolean;
    }
}

// Whether the director wants him to miss, until his cigarette is lit again.
export const aim = (events: EventBus<GameEvents>): Listening => {
    let missesAll = false;
    return {
        source: () => ({ missesAll }),
        stop: stopAll([
            events.on('misses.wished', () => {
                missesAll = true;
            }),
            events.on('cig.lit', () => {
                missesAll = false;
            }),
        ]),
    };
};
