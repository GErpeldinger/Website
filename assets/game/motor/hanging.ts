import type { Outcome } from '../ports/motor';
import type { MoveContext } from './move';

// Hangs from the first edge his hands pass on the way down, and lets go after `ms`. His hands must be
// free for it.
export function* hang(
    { world, body, hands }: MoveContext,
    ms: number,
): Generator<void, Outcome> {
    const page = world();
    if (hands.pieces.length > 0 || page.monkeyHeld || body().flying) {
        return 'failed';
    }
    page.hangFor(ms);
    for (;;) {
        yield;
        // The page was measured again, or the visitor has him: the edge is no longer this move's.
        if (world() !== page || world().monkeyHeld) {
            return 'failed';
        }
        const { hang: state } = page;
        if (state === 'done' || state === 'failed') {
            return state;
        }
    }
}
