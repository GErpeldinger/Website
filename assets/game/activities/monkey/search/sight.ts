import type { Context } from '../../../brain/behaviour';
import type { Point } from '../../../events/game_events';
import { WALL_MARGIN } from '../../../ports/monkey';
import { UNDERFOOT } from '../../../ports/monkey_cigarette';
import { superAllowed } from '../super/allowed';

// The search's id (a behaviour's id is its path), for the time it spent suspended.
const SEARCH = 'monkey/search';

// From the top of his head down to this far, in his own px, it lies on something, not on the floor he is on.
const RAISED = 55;

// The cigarette he looks for, as the world is at one moment. Places are on the page, and distances from him in
// his own px.
export interface Sight {
    readonly cigarette: Point;
    // The visitor has it in hand.
    readonly held: boolean;
    // It lies up on the page, higher than his arm goes from the road, and whether he can go there: it lies
    // still, and there is a way.
    readonly up: boolean;
    readonly still: boolean;
    readonly outOfReach: boolean;
    // Out of his reach, in that hand or up there: super-monkey's to end, no giving up on it.
    readonly withheld: boolean;
    readonly monkeyX: number;
    readonly monkeyTop: number;
    // How many px of the page one of his own is.
    readonly scale: number;
    readonly onFloor: boolean;
    // Up on the page, he stands on a piece or hangs from it.
    readonly onPiece: boolean;
    // In the picture, smaller than on the page and behind it.
    readonly away: boolean;
    readonly pageWidth: number;
    // What a notch covers of its sides.
    readonly pageInset: number;
    // The nearest to it he can stand, and how far that is, to his right.
    readonly x: number;
    readonly dx: number;
    // How far it is over his head.
    readonly above: number;
    // It lies on a piece, or is in the air.
    readonly raised: boolean;
    // It lies lower than his feet.
    readonly below: boolean;
    // Game time, and how much of it the search was not suspended (a flee), in ms.
    readonly now: number;
    readonly searched: number;
}

// Near enough across to pick it up, or to jump straight up at it, in his own px.
const REACHED = 10;

export const isUnder = ({ dx }: Pick<Sight, 'dx'>): boolean =>
    Math.abs(dx) <= REACHED;

// A walk that took him less than this far, in px, got him nowhere.
const MOVED = 1;

export const hasMoved = (
    from: Pick<Sight, 'monkeyX'>,
    { monkeyX = from.monkeyX }: Context,
): boolean => Math.abs(monkeyX - from.monkeyX) >= MOVED;

// At rest on a roof of the picture, where he can stay as well as on a piece.
export const isOnRoof = ({ inBackground, seats = [] }: Context): boolean =>
    inBackground === true && seats.length > 0;

// The time the search has had: a flee does not count.
export const searchedFor = ({ now, away }: Context): number =>
    now - (away?.[SEARCH] ?? 0);

// Undefined when the cigarette is no longer on the page (it was measured again and gave it back,
// or super-monkey took it) or the world does not say.
export const sight = (context: Context): Sight | undefined => {
    const { cigarette, monkeyX, monkeyTop, onFloor, pageWidth } = context;
    if (
        cigarette === undefined ||
        monkeyX === undefined ||
        monkeyTop === undefined ||
        onFloor === undefined ||
        pageWidth === undefined
    ) {
        return undefined;
    }
    const { monkeyScale: scale = 1 } = context;
    const margin = WALL_MARGIN * scale;
    const x = Math.max(margin, Math.min(pageWidth - margin, cigarette.x));
    const held = context.cigaretteHeld === true;
    const outOfReach = context.cigaretteOutOfReach === true;
    const above = (monkeyTop - cigarette.y) / scale;
    return {
        cigarette,
        held,
        up: context.cigaretteUp === true && !held,
        still: context.cigaretteStill === true,
        outOfReach,
        withheld: outOfReach && superAllowed(context),
        monkeyX,
        monkeyTop,
        scale,
        onFloor,
        onPiece:
            !onFloor && (context.grounded === true || context.hanging === true),
        away: context.inBackground === true,
        pageWidth,
        pageInset: context.pageInset ?? 0,
        x,
        dx: (x - monkeyX) / scale,
        above,
        raised: above > -RAISED,
        below: above < -UNDERFOOT,
        now: context.now,
        searched: searchedFor(context),
    };
};
