import type { Context } from '../../../brain/behaviour';
import type { RebuildWish } from '../../../events/game_events';

// The ids of the behaviours that rebuild (a behaviour's id is its path).
export const REBUILD = 'monkey/rebuild';
export const LAZY = 'monkey/lazy_rebuild';
export const HURRY = 'monkey/hurry';
export const RUSH = 'monkey/rush';
export const SUPER = 'monkey/super';
export const FINALE = 'monkey/finale';

export const isLazy = ({ running }: Context): boolean =>
    running?.includes(LAZY) === true;

// There is a piece away from home that he can bring back: one lying about, one in his hands, or one he
// put back badly.
export const hasWork = ({
    loosePieces = [],
    turnedPieces = [],
    carrying = [],
}: Context): boolean =>
    [...loosePieces, ...turnedPieces, ...carrying].length > 0;

// He is at a rebuild the visitor asked for: another must not queue behind it.
export const isAskedFor = ({ running }: Context): boolean =>
    running?.some((id) => [REBUILD, HURRY, RUSH].includes(id)) === true;

// Pressed again, he can throw home what lies about, unless he does already or motion is reduced.
export const canRush = (context: Context): boolean => {
    const { running, loosePieces = [], reducedMotion } = context;
    return (
        isAskedFor(context) &&
        running?.includes(RUSH) !== true &&
        reducedMotion === false &&
        loosePieces.length > 0
    );
};

// How many pieces the visitor caught in the air since he last asked for a rebuild.
export const catchesIn = ({ caughtSince = {} }: Context): number =>
    Math.min(caughtSince[REBUILD] ?? Infinity, caughtSince[HURRY] ?? Infinity);

// He is tidying up, hurried or not, or taking his bow: whatever else happens, he does not lose his cigarette now.
export const isRebuilding = ({ running }: Context): boolean =>
    running?.some((id) => [REBUILD, LAZY, HURRY, RUSH, FINALE].includes(id)) ===
    true;

// How many pieces are away from home, wherever they are, or badly put there.
export const piecesOut = ({
    loosePieces = [],
    turnedPieces = [],
    flyingPieces = [],
    carrying = [],
    pieceHeld,
}: Context): number =>
    loosePieces.length +
    turnedPieces.length +
    flyingPieces.length +
    carrying.length +
    (pieceHeld === true ? 1 : 0);

// How many of these pieces are home, or on their way there.
export const gone = (
    pieces: readonly number[],
    { loosePieces = [], carrying = [] }: Context,
): number =>
    pieces.filter(
        (id) =>
            !carrying.includes(id) &&
            !loosePieces.some((piece) => piece.id === id),
    ).length;

// How many hurried rebuilds came before this one, which has started.
export const turnOf = ({ starts = {} }: Context): number =>
    Math.max(0, (starts[REBUILD] ?? 0) + (starts[HURRY] ?? 0) - 1);

// What the director asked of this rebuild.
export const wishOf = ({ trigger }: Context): RebuildWish | undefined =>
    trigger?.name === 'rebuild.requested' ? trigger.payload : undefined;

// The seed and the number (from 0) that say how this rebuild goes: the page's own, or those of the
// one the director replays.
export const placeOf = (context: Context): { seed: number; turn: number } => {
    const { seed, count } = wishOf(context) ?? {};
    return {
        seed: seed ?? context.seed ?? 0,
        turn: count ?? turnOf(context),
    };
};
