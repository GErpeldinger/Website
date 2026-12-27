import type { Act } from '../../../brain/behaviour';
import type { Pace } from '../../../ports/monkey';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import type { Steps } from './show_number';
import { flightHome, throwHome } from './throw';

// Takes the piece in his hands home, or throws it there if he knows which it is and may. Gives back
// how many got home, or are on their way.
export function* deliver(
    act: Act,
    id: number,
    pace: Pace,
    thrown?: LoosePiece,
): Steps<number> {
    const context = act.context();
    const path = thrown && flightHome(thrown, context);
    const outcome =
        thrown && path
            ? yield* throwHome(thrown, path, context)
            : yield { type: 'place', piece: id, pace };
    if (outcome === 'failed') {
        // Still in his hands: let it fall rather than walk about with it.
        yield { type: 'drop' };
        return 0;
    }
    return 1;
}

// Goes for one piece and brings it home, in his hands all the way unless he `throws`.
export function* bring(
    act: Act,
    piece: LoosePiece,
    pace: Pace,
    throws: boolean,
): Steps<number> {
    const { id } = piece;
    return (yield { type: 'carry', piece: id, pace }) === 'failed'
        ? 0
        : yield* deliver(act, id, pace, throws ? piece : undefined);
}
