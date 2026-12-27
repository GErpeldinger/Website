import type { Context } from '../../../brain/behaviour';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import { away, closeness } from './near';

export interface Sweep {
    // In the order he gets to them.
    readonly pieces: readonly LoosePiece[];
    readonly fit: number;
}

export interface SweepSize {
    readonly least: number;
    readonly most: number;
    readonly reach: number;
}

// The pieces he would run past going one way, the nearest first, up to `most` of them: undefined
// when fewer than `least` lie within `reach`. The more there are, and the closer, the better.
const oneWay = (
    pieces: readonly LoosePiece[],
    context: Context,
    { least, most, reach }: SweepSize,
): Sweep | undefined => {
    const near = pieces
        .filter((piece) => away(piece, context) <= reach)
        .toSorted((a, b) => away(a, context) - away(b, context))
        .slice(0, most);
    const last = near.at(-1);
    return last && near.length >= least
        ? {
              pieces: near,
              fit: (near.length / most) * closeness(away(last, context)),
          }
        : undefined;
};

// The better of the two ways.
export const sweep = (
    pieces: readonly LoosePiece[],
    context: Context,
    size: SweepSize,
): Sweep | undefined => {
    const { monkeyX = 0 } = context;
    const left = oneWay(
        pieces.filter(({ x }) => x < monkeyX),
        context,
        size,
    );
    const right = oneWay(
        pieces.filter(({ x }) => x >= monkeyX),
        context,
        size,
    );
    return left && right
        ? left.fit > right.fit
            ? left
            : right
        : (left ?? right);
};
