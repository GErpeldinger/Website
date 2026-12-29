import { Vector, type Body } from 'matter-js';
import type { Point } from '../events/game_events';
import { MONKEY_WIDTH, type PieceSpec } from './bodies';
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

type Shape = Pick<Body, 'vertices'>;

// The top of a shape as far as `side` on each side of `x`: it may lean, and rise towards one.
const crestOf = (shape: Shape, x: number, side: number): number => {
    const [peak] = [...shape.vertices].sort((a, b) => a.y - b.y);
    return topOf(shape, clamp(peak?.x ?? x, x - side, x + side));
};

// A piece as the page draws it, which may be lower than its body, or higher.
export interface Drawn extends Edge {
    readonly width: number;
    readonly ink?: PieceSpec['ink'];
}

const shapeOf = ({ body, width, ink }: Drawn): Shape => {
    if (!ink) {
        return body;
    }
    const { angle, position } = body;
    const side = width / 2;
    return {
        vertices: [
            { x: -side, y: ink.top },
            { x: side, y: ink.top },
            { x: side, y: ink.bottom },
            { x: -side, y: ink.bottom },
        ].map((corner) => Vector.add(position, Vector.rotate(corner, angle))),
    };
};

// How far under his soles the highest thing under his hips is drawn, less than 0 when it is over them.
export const sinkUnder = (
    pieces: readonly Drawn[],
    { x, y }: Point,
): number => {
    const tops = pieces
        .filter(({ body }) => Math.abs(crestOf(body, x, HIPS) - y) <= LEVEL)
        .map((piece) =>
            piece.traits.round
                ? topAt(piece, clamp(piece.body.position.x, x - HIPS, x + HIPS))
                : crestOf(shapeOf(piece), x, HIPS),
        );
    return tops.length > 0 ? Math.min(...tops) - y : 0;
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
        const crest = crestOf(body, x, MONKEY_WIDTH / 2);
        return [x - HIPS, x + HIPS].some((at) => topOf(body, at) < Infinity) &&
            crest >= y - most &&
            crest <= y + far
            ? [crest]
            : [];
    });
    return crests.length > 0 ? Math.min(...crests) : undefined;
};
