import type { Act } from '../../../brain/behaviour';
import type { MonkeyRequest } from '../../../ports/monkey';
import { deal } from './armful';
import type { Steps } from './show_number';
import { gone } from './state';
import { slap } from './straighten';

type Misplace = Extract<MonkeyRequest, { type: 'misplace' }>;

// He deals his armful, these letters last and out of place. He notices, then slaps them home. They would
// go there without him, whatever stops him. Returns how many pieces have left for their home.
export function* slip(
    act: Act,
    misplaced: Omit<Misplace, 'type'>,
    notice: () => Steps<void>,
): Steps<number> {
    const { pieces } = misplaced;
    const others = yield* deal(act, pieces);
    if (act.context().zeroGravity === true) {
        return others + (yield* deal(act));
    }
    const placed = yield { type: 'misplace', ...misplaced };
    if (placed === 'done') {
        yield* notice();
        yield* slap(act, pieces);
    }
    return others + gone(pieces, act.context());
}
