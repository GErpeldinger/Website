import type { Point } from '../events/game_events';
import { isBeyond } from './holds';
import type { Hold } from './climb';
import { STRETCH, type Stroke } from './strokes';
import type { Grip as Target } from './ways';

// These go over an edge.
export const OVER: ReadonlySet<Hold['type']> = new Set([
    'rise',
    'lower',
    'out',
]);
// These end on his feet.
export const ON_FEET: ReadonlySet<Hold['type']> = new Set([
    'rise',
    'drop',
    'out',
]);

export interface Running {
    type: Hold['type'];
    stroke: Stroke;
    // How many steps of it are over.
    done: number;
    // How far he was from where it starts.
    off: Point;
    // What his hands are on at first, and at last.
    from: Target | undefined;
    to: Target | undefined;
}

// What his weight is on: the higher of the two as far as his arms reach it, and nothing in a leap until he
// is there.
export const bearing = (
    { from, to, type }: Running,
    part: number,
    { x, y }: Point,
): Target | undefined => {
    if (type === 'leap' || type === 'spring') {
        return part === 1 ? to : undefined;
    }
    if (!from || !to || part === 1) {
        return to ?? from;
    }
    const [high, low] = to.at.y <= from.at.y ? [to, from] : [from, to];
    return isBeyond(high.at, { x, y }, STRETCH) ? low : high;
};
