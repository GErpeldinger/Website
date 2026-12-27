import type { ContextSource } from '../brain/behaviour';
import type { EventBus } from '../events/event_bus';
import type { GameEvents } from '../events/game_events';

declare module '../brain/behaviour' {
    interface ContextFields {
        // The visitor is handling something, or has just let go of it: what is knocked loose now is
        // his doing.
        readonly visitorBreaking: boolean;
    }
}

// How long what he set in motion goes on knocking things loose, in ms of game time: 2.4 s at most,
// measured on 60 of each.
const AFTERMATH = 3000;

export interface Mischief {
    source: ContextSource;
    stop: () => void;
}

// Who is to blame for a piece knocked loose: `item.freed` names the impact, not whose it was.
export const mischief = (
    events: EventBus<GameEvents>,
    now: () => number,
): Mischief => {
    const busy = new Set<'hand' | 'wind'>();
    let lastAt = -Infinity;
    const begin = (what: 'hand' | 'wind') => (): void => {
        busy.add(what);
    };
    const end = (what: 'hand' | 'wind') => (): void => {
        busy.delete(what);
        lastAt = now();
    };
    const strike = (): void => {
        lastAt = now();
    };
    const off = [
        events.on('item.grabbed', begin('hand')),
        events.on('item.dropped', end('hand')),
        events.on('item.thrown', end('hand')),
        events.on('monkey.grabbed', begin('hand')),
        events.on('monkey.dropped', end('hand')),
        events.on('monkey.thrown', end('hand')),
        events.on('tornado.started', begin('wind')),
        events.on('tornado.ended', end('wind')),
        events.on('bomb.exploded', strike),
        events.on('gravity.changed', strike),
    ];
    return {
        source: () => ({
            visitorBreaking: busy.size > 0 || now() - lastAt <= AFTERMATH,
        }),
        stop: (): void => {
            for (const unsubscribe of off) {
                unsubscribe();
            }
        },
    };
};
