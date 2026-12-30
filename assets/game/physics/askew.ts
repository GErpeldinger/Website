import type { Point } from '../events/game_events';
import { scaleOf, type Bounds } from './bodies';
import { boxOf, HEADROOM } from './edge';

// How far the ends of a piece badly put may be from their place, in px: a long one leans less, to stay
// off its neighbours.
const ASIDE = 40;

interface Homed {
    readonly width: number;
    readonly height: number;
    readonly home: Point;
}

// How a piece thrown home to lean so ends there, in radians. Straight, if it would hang low enough to
// bar the monkey's way.
export const leanAtHome = (
    piece: Homed,
    lean: number,
    bounds: Bounds,
): number => {
    const long = Math.max(piece.width, piece.height);
    const most = Math.asin(Math.min(1, (2 * ASIDE) / long));
    // From level, whichever way up it is.
    const tilt = Math.asin(Math.sin(lean));
    const angle =
        lean - tilt + Math.sign(tilt) * Math.min(Math.abs(tilt), most);
    const { bottom } = boxOf(piece, { ...piece.home, angle });
    return bottom > bounds.floor - HEADROOM * scaleOf(bounds) ? 0 : angle;
};
