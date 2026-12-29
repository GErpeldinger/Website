import type { EventBus } from '../events/event_bus';
import type { GameEvents } from '../events/game_events';
import { after, nextFrame, now } from './hand';
import type { Scenario } from './scenarios';

const sendJet = (events: EventBus<GameEvents>): void => {
    events.emit('plane.wished', { kind: 'jet' }, 'director');
};

// A piece at its place, but turned.
const CROOKED = '[data-physics][style*="translate(0px, 0px) rotate("]';

// How long he may take to put a piece back badly, and to be done with it.
const WAIT_MS = 60_000;
const DONE_MS = 4000;

// The jet comes once a piece hangs badly.
export const sendJetOnceCrooked = (events: EventBus<GameEvents>): void => {
    const until = now() + WAIT_MS;
    const look = (): void => {
        if (document.querySelector(CROOKED)) {
            after(DONE_MS, () => {
                sendJet(events);
            });
        } else if (now() < until) {
            nextFrame(look);
        }
    };
    nextFrame(look);
};

// The planes come by themselves, minutes apart: these send the next one now.
export const planes: readonly Scenario[] = [
    {
        label: 'An airliner passes',
        note: 'High in the sky, at the top of the page: about 38 s on a wide one. Well in sight, he may look up, if he is doing nothing. None under reduced motion.',
        run: ({ events }): undefined => {
            events.emit('plane.wished', { kind: 'airliner' }, 'director');
        },
    },
    {
        label: 'A fighter jet passes',
        note: 'Low and fast: watch the page tremble, the hologram and the monkey. One, or two together. By day only, and none under reduced motion or on a weak device.',
        run: ({ events }): undefined => {
            sendJet(events);
        },
    },
];
