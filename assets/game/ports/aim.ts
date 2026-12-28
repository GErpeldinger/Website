import type { EventBus } from '../events/event_bus';
import type { GameEvents, Miss } from '../events/game_events';
import { stopAll, type Listening } from './listening';

declare module '../brain/behaviour' {
    interface ContextFields {
        // The director wished for it: every throw that may go wrong does, this way.
        readonly wishedMiss: Miss;
    }
}

// How the director wants his throws to go wrong, until his cigarette is lit again.
export const aim = (events: EventBus<GameEvents>): Listening => {
    let wishedMiss: Miss | undefined;
    return {
        source: () => (wishedMiss === undefined ? {} : { wishedMiss }),
        stop: stopAll([
            events.on('misses.wished', ({ how }) => {
                wishedMiss = how;
            }),
            events.on('cig.lit', () => {
                wishedMiss = undefined;
            }),
        ]),
    };
};
