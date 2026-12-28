import {
    wait,
    type Act,
    type Context,
    type Step,
} from '../../../brain/behaviour';
import type { Gag } from '../../../events/game_events';
import type { MonkeyRequest } from '../../../ports/monkey';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import type { Outcome } from '../../../ports/motor';
import { drawFrom } from './bag';
import repertoire from './repertoire.json';
import { placeOf, wishOf } from './state';

const { area, least, full, drag, fail, count } = repertoire.haul;

// The first struggle of a page is the first of them.
const GAGS = ['count', 'fail', 'drag'] as const;
// The same without the drag, for a piece that lies under its home, or too far from it.
const LIFTS = ['count', 'fail'] as const;
// Of the page's seed, so that the gag and the finale do not go in pairs.
const SHIFT = 0.37;

// What he may say as he struggles.
export const HAUL_LINES: readonly string[] = ['heavy', 'onThree'];

// The board: the largest heavy piece over a set size, which he keeps for last. None where nothing
// weighs: he pushes it home like the rest.
export const haulOf = ({
    loosePieces = [],
    zeroGravity,
}: Context): readonly LoosePiece[] =>
    zeroGravity === true
        ? []
        : loosePieces
              .filter((piece) => piece.heavy && piece.area >= area)
              .toSorted((a, b) => b.area - a.area)
              .slice(0, 1);

// Below this many pieces, he just carries it.
export const deservesStruggle = (size: number): boolean => size >= least;

// How he struggles: as the director asked, or as his turn and where the piece lies say.
export const gagFor = (context: Context, { x, homeX }: LoosePiece): Gag => {
    const away = Math.abs(homeX - x);
    const { seed: page, turn } = placeOf(context);
    const seed = page + SHIFT;
    return (
        GAGS.find((gag) => gag === wishOf(context)?.gag) ??
        (away >= drag.least && away <= drag.most
            ? drawFrom(GAGS, seed, turn)
            : drawFrom(LIFTS, seed, turn))
    );
};

// He struggles with the board, then has it in his hands: overhead, or by the edge once he has pulled
// it under its home. In full, with the words and the pause, when the whole page was broken. Off the
// floor, planted in a side of the page, it is only carried.
export function* haul(
    act: Act,
    piece: LoosePiece,
    size: number,
): Generator<Step<MonkeyRequest>, Outcome, Outcome> {
    const lift = { type: 'carry', piece: piece.id, pace: 'run' } as const;
    if (!piece.onFloor) {
        return yield lift;
    }
    const context = act.context();
    const whole = size >= full || wishOf(context)?.gag !== undefined;
    const gag = gagFor(context, piece);
    act.say(gag === 'count' ? 'onThree' : 'heavy', undefined, { force: true });
    if (gag === 'drag') {
        return yield { type: 'drag', piece: piece.id, pace: 'walk' };
    }
    const { lifts, angle, short, long, rest } = gag === 'count' ? count : fail;
    const strained = yield {
        type: 'strain',
        piece: piece.id,
        lifts,
        angle,
        ms: whole ? long : short,
        pace: 'run',
    };
    if (strained === 'failed') {
        return 'failed';
    }
    if (whole) {
        yield wait(rest);
    }
    return yield lift;
}
