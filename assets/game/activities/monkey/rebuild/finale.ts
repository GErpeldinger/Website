import type { Context } from '../../../brain/behaviour';
import type { Finale } from '../../../events/game_events';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import { drawFrom } from './bag';
import repertoire from './repertoire.json';
import { turnOf, wishOf } from './state';

const { least } = repertoire.finale;

// The first rebuild of a page ends with the first of them. How he plays each is `monkey/finale`'s.
const FINALES = ['frame', 'letter', 'light', 'bow'] as const;

// How this rebuild ends, if it comes to deserve it: the one the director asked for, or its turn's.
export const finaleFor = (context: Context): Finale =>
    FINALES.find((finale) => finale === wishOf(context)?.finale) ??
    drawFrom(FINALES, context.seed ?? 0, turnOf(context));

// A few pieces put back are a chore, not a show.
export const deservesFinale = (size: number): boolean => size >= least;

// The light piece he "forgets", for the letter's finale: the farthest from him, which he would leave
// for last anyway. Where nothing falls, nothing is flicked over the shoulder.
export const forgotten = (
    finale: Finale | undefined,
    { loosePieces = [], monkeyX = 0, zeroGravity }: Context,
): readonly LoosePiece[] => {
    const away = ({ x }: LoosePiece): number => Math.abs(x - monkeyX);
    return finale === 'letter' && zeroGravity !== true
        ? loosePieces
              .filter(({ light }) => light)
              .toSorted((a, b) => away(b) - away(a))
              .slice(0, 1)
        : [];
};
