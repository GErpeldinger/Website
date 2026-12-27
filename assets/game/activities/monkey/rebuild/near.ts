import type { Context } from '../../../brain/behaviour';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import repertoire from './repertoire.json';

// How far a piece lies from him, across.
export const away = ({ x }: LoosePiece, { monkeyX = 0 }: Context): number =>
    Math.abs(x - monkeyX);

// The nearest to him, the first of them when several are; undefined without a piece.
export const nearest = (
    pieces: readonly LoosePiece[],
    context: Context,
): LoosePiece | undefined =>
    pieces.toSorted((a, b) => away(a, context) - away(b, context))[0];

// How well a trip of this many px suits him: 1 on the spot, half of it `near` px away.
export const closeness = (distance: number): number =>
    1 / (1 + distance / repertoire.near);
