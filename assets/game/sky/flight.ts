import type { Point } from '../events/game_events';
import { chance, diceOf } from '../projection/dice';
import { clamp, lerp } from '../projection/vector';
import data from './air_traffic.json';

// The sky as the page leaves it to the planes: its width, and how high the first text on it is.
export interface OpenSky {
    width: number;
    clear: number;
}

// Which flight of the page it is, from 0: the same seed and turn always give the same one.
export interface Turn {
    seed: number;
    turn: number;
}

// A plane's way across the page: the top left corner of its box at both ends, in page pixels.
export interface Flight {
    size: number;
    from: Point;
    to: Point;
    // Where it heads, in degrees from the right.
    course: number;
    ms: number;
}

const { size: sizes, lowest, margin, trail, pixelsPerSecond } = data.airliner;

const courseOf = (from: Point, to: Point): number =>
    (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;

// An airliner stays over the first line of the text, whose colour is that of its trail, and is as
// small as the room there. It is gone once its trail is.
export const airlinerFlight = (
    { width, clear }: OpenSky,
    { seed, turn }: Turn,
): Flight => {
    // The turn first: the dice barely tell apart two names that differ by their end.
    const roll = diceOf(`${String(turn)} airliner ${String(seed)}`);
    const room = Math.min(clear, lowest);
    const size = clamp(room * sizes.share, sizes.least, sizes.most);
    const gap = room * margin;
    const low = room - gap - size;
    const high = Math.min(gap, low);
    const rightwards = chance(roll, 0.5);
    const from = {
        x: rightwards ? -size : width,
        y: lerp(high, low, roll()),
    };
    const to = {
        x: rightwards ? width + size * trail : -size * (trail + 1),
        y: lerp(high, low, roll()),
    };
    return {
        size,
        from,
        to,
        course: courseOf(from, to),
        ms: (Math.hypot(to.x - from.x, to.y - from.y) / pixelsPerSecond) * 1000,
    };
};

// The middle of the plane, once `part` of its way is done.
export const placeOf = ({ size, from, to }: Flight, part: number): Point => ({
    x: lerp(from.x, to.x, part) + size / 2,
    y: lerp(from.y, to.y, part) + size / 2,
});
