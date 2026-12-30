import type { Point } from '../events/game_events';

// What he holds overhead: straight above his centre, in his own px, as every length here but the heights of
// the pieces. `scale` is how many px of the page one of them is.
export const OVERHEAD: Point = { x: 0, y: -52 };

// Two pieces of a stack overlap: this much of the way between their centres is left.
const PILED = 0.6;
// One sway of the stack, in ms, how much later each piece follows, and how far the second one
// leans, in px and radians: the higher, the further.
const SWAY = 700;
const LAG = 0.5;
const LEAN = 0.9;
const TILT = 0.04;

// Where a stack of pieces of these heights rests, from his centre, the bottom one first.
export const slots = (
    heights: readonly number[],
    scale: number,
): readonly Point[] => {
    let y = OVERHEAD.y * scale;
    return heights.map((height, level) => {
        const below = heights[level - 1];
        if (below !== undefined) {
            y -= ((below + height) / 2) * PILED;
        }
        return { x: OVERHEAD.x, y };
    });
};

// Where the piece at `level` of a stack that comes apart ends up, from its place, and how it leans: to
// one side then the other, so that no two of them touch and hold each other up.
export const apart = (
    level: number,
    scale: number,
): { x: number; angle: number } => {
    const side = level % 2 === 0 ? -1 : 1;
    return { x: side * (30 + 5 * level) * scale, angle: side * 0.5 };
};

// How far the piece at `level` (from 0, which he holds) leans out of the stack after `ms`.
export const sway = (
    level: number,
    ms: number,
    scale: number,
): { x: number; angle: number } => {
    const wave = Math.sin((ms / SWAY) * 2 * Math.PI - level * LAG);
    return {
        x: wave * LEAN * level * level * scale,
        angle: wave * TILT * level,
    };
};
