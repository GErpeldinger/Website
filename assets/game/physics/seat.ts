import type { Point } from '../events/game_events';
import { topAt, type Edge } from './holds';

// His hips, from his middle to each side.
const HIPS = 10;
// Bodies at rest sink a little in one another, and he may sit on what leans, or on a disc.
const LEVEL = 6;

// What he can sit on where he stands, his soles at a point: under each of his hips, something as high as
// they are. Two neighbours do, as the letters of a word. None when a hip would hang in the air.
export const seatsUnder = <Id>(
    pieces: readonly (Edge & { readonly id: Id })[],
    { x, y }: Point,
): Id[] => {
    const [left, right] = [x - HIPS, x + HIPS].map((at) =>
        pieces.find((piece) => Math.abs(topAt(piece, at) - y) <= LEVEL),
    );
    return left && right ? [left.id, right.id] : [];
};
