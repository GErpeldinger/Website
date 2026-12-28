import type { Context } from '../../../brain/behaviour';
import type { Point } from '../../../events/game_events';
import { WALL_MARGIN } from '../../../ports/monkey';
import { superAllowed } from '../super/allowed';

// The search's id (a behaviour's id is its path), for the time it spent suspended.
const SEARCH = 'monkey/search';

// Who has the cigarette. Withheld is super-monkey's to end: no giving up on it.
type Hold = 'none' | 'visitor' | 'withheld';

// The cigarette he looks for, as the world is at one moment. Distances are in px.
export interface Sight {
    readonly cigarette: Point;
    readonly hold: Hold;
    readonly monkeyX: number;
    readonly monkeyTop: number;
    readonly onFloor: boolean;
    readonly pageWidth: number;
    // The nearest to it he can stand, and how far that is, to his right.
    readonly x: number;
    readonly dx: number;
    // How far it is over his head.
    readonly above: number;
    // Game time, and how much of it the search was not suspended (a flee), in ms.
    readonly now: number;
    readonly searched: number;
}

// The time the search has had: a flee does not count.
export const searchedFor = ({ now, away }: Context): number =>
    now - (away?.[SEARCH] ?? 0);

const holdOf = (context: Context): Hold => {
    if (context.cigaretteHeld !== true) {
        return 'none';
    }
    return context.cigaretteOutOfReach === true && superAllowed(context)
        ? 'withheld'
        : 'visitor';
};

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
    const x = Math.max(
        WALL_MARGIN,
        Math.min(pageWidth - WALL_MARGIN, cigarette.x),
    );
    return {
        cigarette,
        hold: holdOf(context),
        monkeyX,
        monkeyTop,
        onFloor,
        pageWidth,
        x,
        dx: x - monkeyX,
        above: monkeyTop - cigarette.y,
        now: context.now,
        searched: searchedFor(context),
    };
};
