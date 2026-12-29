import type { Body } from 'matter-js';
import type { Point } from '../events/game_events';
import { MONKEY_WIDTH } from './bodies';
import { clamp, topAt, topOf, type Edge } from './holds';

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

// The top of a body under all of him: it may lean, and rise from his hips to his side.
const crestOf = (body: Body, x: number): number => {
    const [peak] = [...body.vertices].sort((a, b) => a.y - b.y);
    const side = MONKEY_WIDTH / 2;
    return topOf(body, clamp(peak?.x ?? x, x - side, x + side));
};

// How high the first piece under one of his hips is, at most `far` under his soles, or `over` over them. Past
// the middle of a low one, he is in front of it.
export const edgeUnder = (
    pieces: readonly Edge[],
    { x, y }: Point,
    far: number,
    over: number,
): number | undefined => {
    const crests = pieces.flatMap(({ body }) => {
        const { min, max } = body.bounds;
        const most = Math.min(over, (max.y - min.y) / 2);
        const crest = crestOf(body, x);
        return [x - HIPS, x + HIPS].some((at) => topOf(body, at) < Infinity) &&
            crest >= y - most &&
            crest <= y + far
            ? [crest]
            : [];
    });
    return crests.length > 0 ? Math.min(...crests) : undefined;
};
