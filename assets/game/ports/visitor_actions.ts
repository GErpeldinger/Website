import type { EventBus, Listener } from '../events/event_bus';
import type { GameEvents } from '../events/game_events';
import { stopAll } from './listening';

// What the live board counts, under the names the server gives them (src/Board/Enum/Action.php).
export const visitorActionNames = [
    'bombs',
    'tornadoes',
    'throws',
    'repairs',
] as const;
export type VisitorAction = (typeof visitorActionNames)[number];

// Tells each thing the visitor did, once, until it is stopped. What the monkey does is not told, nor
// what the director panel fires.
export const visitorActions = (
    events: EventBus<GameEvents>,
    count: (action: VisitorAction) => void,
): (() => void) => {
    // The pieces away from home that no counted repair was asked for.
    const broken = new Set<number>();
    const real =
        <Payload>(then: (payload: Payload) => void): Listener<Payload> =>
        (payload, origin) => {
            if (origin !== 'director') {
                then(payload);
            }
        };
    const one = (action: VisitorAction): Listener<unknown> =>
        real(() => {
            count(action);
        });
    return stopAll([
        // Not when it is placed: a page measured again puts it out before it did anything.
        events.on('bomb.exploded', one('bombs')),
        events.on('tornado.started', one('tornadoes')),
        // Only his hand throws: what the monkey sends home is a delivery, with no event.
        events.on('item.thrown', one('throws')),
        events.on('monkey.thrown', one('throws')),
        events.on(
            'item.freed',
            real(({ id }) => {
                broken.add(id);
            }),
        ),
        events.on(
            'item.restored',
            real(({ id }) => {
                broken.delete(id);
            }),
        ),
        events.on(
            'page.measured',
            real(() => {
                broken.clear();
            }),
        ),
        // The press, not `rebuild.finished`, which a small repair never says. A press that only hurries
        // the monkey, or finds the page whole, repairs nothing more.
        events.on(
            'rebuild.requested',
            real(() => {
                if (broken.size > 0) {
                    broken.clear();
                    count('repairs');
                }
            }),
        ),
    ]);
};
