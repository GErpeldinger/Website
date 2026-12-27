import type { EventBus } from '../events/event_bus';
import type { GameEvents, Point } from '../events/game_events';
import { after, centre, letGo, nextFrame, now, take } from './hand';

// A piece on its way home rises this fast, in px per frame: one lying about does not.
const RISE = 3;
// How long the hand keeps each, and how long it tries.
const HOLD_MS = 1200;
const TRY_MS = 30_000;

// The hand catches `count` pieces on their way home, one after the other. Nothing on the page says
// which ones fly: it tries every loose one that rises, and the world says when it got one.
export const catchFlying = (
    events: EventBus<GameEvents>,
    count: number,
): void => {
    let left = count;
    let caught = false;
    const off = events.on('item.caught', () => {
        caught = true;
    });
    const until = now() + TRY_MS;
    let seen = new Map<Element, Point>();
    const look = (): void => {
        const before = seen;
        seen = new Map();
        for (const piece of document.querySelectorAll('[data-state="loose"]')) {
            const at = centre(piece);
            seen.set(piece, at);
            const last = before.get(piece);
            if (!last || last.y - at.y < RISE) {
                continue;
            }
            const hand = take(piece);
            if (caught) {
                caught = false;
                left--;
                after(HOLD_MS, () => {
                    letGo(hand);
                    next();
                });
                return;
            }
            // One he carries, which cannot be taken.
            letGo(hand);
        }
        next();
    };
    const next = (): void => {
        if (left > 0 && now() < until) {
            nextFrame(look);
        } else {
            off();
        }
    };
    next();
};
