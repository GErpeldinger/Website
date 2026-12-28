import type { Spot } from './delivery';
import type { Stuck } from './edge';
import { FULL_TURN } from './motion';

// How long a piece that has just planted itself shakes, in ms, and how fast, in shakes per ms.
export const QUIVER_MS = 500;
const PACE = 12 / 1000;
// How far its free end swings at first, in px, and at most how much the whole turns, in radians.
const SWING = 22;
const TURN = 0.2;

// Where it is with `ms` left to shake: it turns about the point where it is stuck, less and less.
export const quiverAt = ({ spot, at, box }: Stuck, ms: number): Spot => {
    const left = ms / QUIVER_MS;
    const size = Math.max(box.right - box.left, box.bottom - box.top);
    const turn =
        Math.min(TURN, SWING / size) *
        left *
        left *
        Math.sin((QUIVER_MS - ms) * PACE * FULL_TURN);
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const x = spot.x - at.x;
    const y = spot.y - at.y;
    return {
        x: at.x + x * cos - y * sin,
        y: at.y + x * sin + y * cos,
        angle: spot.angle + turn,
    };
};
