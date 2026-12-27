import { bring } from './bring';
import { away, closeness, nearest } from './near';
import type { ShowNumber } from './show_number';
import { flightHome } from './throw';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import type { Context } from '../../../brain/behaviour';

// He would throw it from where it lies, which is where he will stand with it.
const thrown = (piece: LoosePiece, context: Context): boolean =>
    flightHome(piece, { ...context, monkeyX: piece.x }) !== undefined;

// The nearest of the pieces he can throw home from where they lie.
export const throwOne: ShowNumber = (pieces, context) => {
    const piece = nearest(
        pieces.filter((each) => thrown(each, context)),
        context,
    );
    return (
        piece && {
            pieces: [piece],
            fit: closeness(away(piece, context)),
            run: (act) => bring(act, piece, 'run', true),
        }
    );
};

// The nearest of the others: he walks there and back, whatever the piece. A light one goes last, as
// another number may take it with more of them.
export const carryOne: ShowNumber = (pieces, context) => {
    const others = pieces.filter((each) => !thrown(each, context));
    const piece =
        nearest(
            others.filter(({ light }) => !light),
            context,
        ) ?? nearest(others, context);
    return (
        piece && {
            pieces: [piece],
            fit: closeness(
                away(piece, context) + Math.abs(piece.homeX - piece.x),
            ),
            run: (act) => bring(act, piece, 'run', true),
        }
    );
};
