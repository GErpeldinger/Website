import type { Context } from '../../../brain/behaviour';
import type { Finale } from '../../../events/game_events';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import { drawFrom } from './bag';
import { haulOf } from './haul';
import repertoire from './repertoire.json';
import { placeOf, wishOf } from './state';

const { least } = repertoire.finale;

// The first rebuild of a page ends with the first of them. How he plays each is `monkey/finale`'s.
const FINALES = ['frame', 'letter', 'light', 'bow'] as const;

// How this rebuild ends, if it comes to deserve it: the one the director asked for, or its turn's.
export const finaleFor = (context: Context): Finale => {
    const { seed, turn } = placeOf(context);
    return (
        FINALES.find((finale) => finale === wishOf(context)?.finale) ??
        drawFrom(FINALES, seed, turn)
    );
};

// A few pieces put back are a chore, not a show.
export const deservesFinale = (size: number): boolean => size >= least;

// The light piece he "forgets", for the letter's finale: the nearest to where the board goes, as he
// ends there, or the farthest from him, which he would leave for last anyway. None where nothing
// falls: a flick over the shoulder needs weight.
export const forgotten = (
    finale: Finale | undefined,
    context: Context,
): readonly LoosePiece[] => {
    const { loosePieces = [], monkeyX = 0, zeroGravity } = context;
    const [board] = haulOf(context);
    const away = ({ x }: LoosePiece): number =>
        board ? -Math.abs(x - board.homeX) : Math.abs(x - monkeyX);
    return finale === 'letter' && zeroGravity !== true
        ? loosePieces
              .filter(({ light }) => light)
              .toSorted((a, b) => away(b) - away(a))
              .slice(0, 1)
        : [];
};
