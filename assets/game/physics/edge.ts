import type { Point } from '../events/game_events';
import { scaleOf, type Bounds } from './bodies';
import type { Spot } from './delivery';
import { FULL_TURN } from './motion';

// Where a piece is, in page pixels.
export interface Box {
    left: number;
    right: number;
    top: number;
    bottom: number;
}

interface Size {
    width: number;
    height: number;
}

// How a piece is stuck in a side of the page.
export interface Stuck {
    spot: Spot;
    // Round it, turned as it is.
    box: Box;
    // The middle of what the side cuts of it, and how long that is.
    at: Point;
    span: number;
}

// How much it leans, in radians: from 25 to 50 degrees, either way.
const LEAST = (25 * FULL_TURN) / 360;
const MOST = (50 * FULL_TURN) / 360;
// How much of it is gone in the side.
const SUNK = 0.2;
// Under it he walks, 70 px tall: both in his own px.
export const HEADROOM = 100;
// How far it stays from the top, and from what is over or under it, and by how much it goes up to do
// so.
const TOP = 8;
const APART = 4;
const UP = 10;

// The box round a piece there, turned as it is.
export const boxOf = ({ width, height }: Size, { x, y, angle }: Spot): Box => {
    const cos = Math.abs(Math.cos(angle));
    const sin = Math.abs(Math.sin(angle));
    const across = (width * cos + height * sin) / 2;
    const down = (width * sin + height * cos) / 2;
    return {
        left: x - across,
        right: x + across,
        top: y - down,
        bottom: y + down,
    };
};

const overlap = (a: Box, b: Box): boolean =>
    a.left < b.right &&
    b.left < a.right &&
    a.top < b.bottom + APART &&
    b.top < a.bottom + APART;

// Where a piece that leans is stuck, its middle at `y`: in the left side, or in the right one.
const stuckAt = (
    { width, height }: Size,
    angle: number,
    y: number,
    side: -1 | 1,
    page: number,
): Stuck => {
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const steep = Math.abs(sin);
    // What is gone is a triangle, then, once its shorter end is in, a band more.
    const gone = SUNK * width * height * steep * cos;
    const corner = Math.min(width * cos, height * steep, Math.sqrt(2 * gone));
    const inside =
        (width * cos + height * steep) / 2 - corner / 2 - gone / corner;
    // The side cuts it between its two ends, and between its top and its bottom.
    const cut = side * inside;
    const top = Math.max(
        (-cut * cos) / sin + width / -2 / steep,
        (cut * sin - height / 2) / cos,
    );
    const edge = side === 1 ? page : 0;
    const spot = { x: edge - cut, y, angle };
    const span = corner / steep / cos;
    return {
        spot,
        box: boxOf({ width, height }, spot),
        at: { x: edge, y: y + top + span / 2 },
        span,
    };
};

// Where a piece plants itself in one side of the page, -1 for the left: a corner in it, as low as it
// can over his head without covering any of `filled`. It leans as drawn, or less where it has no room
// so. Undefined if it has none at all.
export const edgeSpot = (
    size: Size,
    side: -1 | 1,
    bounds: Bounds,
    filled: readonly Box[],
    random: () => number,
): Stuck | undefined => {
    const { width: page, floor } = bounds;
    const head = HEADROOM * scaleOf(bounds);
    const way = random() < 0.5 ? -1 : 1;
    // It may not reach the other side.
    const beyond: Box = {
        ...(side === 1
            ? { left: -Infinity, right: 0 }
            : { left: page, right: Infinity }),
        top: -Infinity,
        bottom: Infinity,
    };
    for (const lean of [LEAST + (MOST - LEAST) * random(), LEAST]) {
        const angle = way * lean;
        const { bottom: down } = boxOf(size, { x: 0, y: 0, angle });
        for (let y = floor - head - down; y - down >= TOP; y -= UP) {
            const stuck = stuckAt(size, angle, y, side, page);
            if (
                ![beyond, ...filled].some((other) => overlap(stuck.box, other))
            ) {
                return stuck;
            }
        }
    }
    return undefined;
};
