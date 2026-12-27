import type { Act, Context, Step } from '../../../brain/behaviour';
import type { MonkeyRequest } from '../../../ports/monkey';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import type { Outcome } from '../../../ports/motor';
import repertoire from './repertoire.json';

const { least, most, reach, speed, gap } = repertoire.stomp;

// The light pieces around him that a stomp sends home, the nearest first: none when they are too
// few to be worth a jump, or when he has no floor to jump from and land on.
export const crowd = (
    pieces: readonly LoosePiece[],
    { monkeyX = 0, grounded, zeroGravity }: Context,
): readonly LoosePiece[] => {
    const away = ({ x }: LoosePiece): number => Math.abs(x - monkeyX);
    const near = pieces
        .filter((piece) => piece.light && away(piece) <= reach)
        .toSorted((a, b) => away(a) - away(b));
    return grounded === true && zeroGravity !== true && near.length >= least
        ? near.slice(0, most)
        : [];
};

// He jumps, and the page shakes as he lands: the pieces around him then fly home one after the
// other. Gives back how many: none if the jump failed or they are gone from there meanwhile.
export function* stomp(
    act: Act,
): Generator<Step<MonkeyRequest>, number, Outcome> {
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
