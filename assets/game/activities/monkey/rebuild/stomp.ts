import type { Act, Context } from '../../../brain/behaviour';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import { away } from './near';
import repertoire from './repertoire.json';
import type { ShowNumber, Steps } from './show_number';

const { least, most, reach, speed, gap } = repertoire.stomp;

// The light pieces around him that a stomp sends home, the nearest first: none when they are too
// few to be worth a jump, or when he has no floor to jump from and land on.
export const crowd = (
    pieces: readonly LoosePiece[],
    context: Context,
): readonly LoosePiece[] => {
    const { grounded, zeroGravity } = context;
    const near = pieces
        .filter((piece) => piece.light && away(piece, context) <= reach)
        .toSorted((a, b) => away(a, context) - away(b, context));
    return grounded === true && zeroGravity !== true && near.length >= least
        ? near.slice(0, most)
        : [];
};

// He jumps, and the page shakes as he lands: the pieces around him then fly home one after the
// other. Gives back how many: none if the jump failed or they are gone from there meanwhile.
export function* stomp(act: Act): Steps<number> {
    if ((yield { type: 'jump', vx: 0, vy: -speed }) === 'failed') {
        return 0;
    }
    const context = act.context();
    const pieces = crowd(context.loosePieces ?? [], context).map(
        ({ id }) => id,
    );
    const outcome = yield { type: 'send', pieces, path: 'arc', gap };
    return outcome === 'done' ? pieces.length : 0;
}

// The more they are, the better it looks.
export const stompCrowd: ShowNumber = (pieces, context) => {
    const around = crowd(pieces, context);
    return around.length === 0
        ? undefined
        : { pieces: around, fit: around.length / most, run: stomp };
};
