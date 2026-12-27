import { after, letGo, nextFrame, now, take } from './hand';

// How long he may take with the others before the hand gives up.
const TRY_MS = 60_000;

// The hand takes a broken piece and keeps it, so that it ends up the last one. Once he stands there
// waiting for it, the hand opens `ms` later.
export const keepLast = (ms: number): void => {
    const piece = document.querySelector('[data-state="loose"]');
    if (!piece) {
        return;
    }
    const hand = take(piece);
    const until = now() + TRY_MS;
    const look = (): void => {
        if (document.querySelector('[data-pose="impatient"]')) {
            after(ms, () => {
                letGo(hand);
            });
        } else if (now() < until) {
            nextFrame(look);
        } else {
            letGo(hand);
        }
    };
    nextFrame(look);
};
