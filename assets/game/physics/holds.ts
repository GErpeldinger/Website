import { Vector, type Body } from 'matter-js';
import type { Point } from '../events/game_events';
import { MONKEY_WIDTH, type PieceSpec } from './bodies';

// His hands on an edge, from the middle of the two to each.
export const HAND = 18;

// What he needs of a body.
export type Outline = Pick<Body, 'angle' | 'bounds' | 'position' | 'vertices'>;

// A piece whose top he could hold: its body, as it hangs now.
export interface Edge {
    readonly body: Outline;
    readonly traits: { readonly round: boolean };
}

// A piece as the page draws it, which may be lower than its body, or higher.
export interface Drawn extends Edge {
    readonly width: number;
    readonly ink?: PieceSpec['ink'];
}

type Shape = Pick<Body, 'vertices'>;

export interface Hold<Piece extends Drawn> {
    piece: Piece;
    at: Point;
    // How far it is from his hands.
    away: number;
}

// The top of a piece at `x`, leaning as it does. Nothing beside it.
export const topAt = ({ body, traits }: Edge, x: number): number => {
    const { bounds, position } = body;
    if (traits.round) {
        const radius = (bounds.max.x - bounds.min.x) / 2;
        return position.y - Math.sqrt(radius ** 2 - (x - position.x) ** 2);
    }
    return topOf(body, x);
};

// The same, as he bumps into it: a disc is a box there.
export const topOf = (
    { vertices }: Pick<Body, 'vertices'>,
    x: number,
): number =>
    Math.min(
        ...vertices.flatMap((from, index) => {
            const to = vertices[(index + 1) % vertices.length] ?? from;
            return Math.sign(from.x - x) !== Math.sign(to.x - x)
                ? [from.y + ((to.y - from.y) * (x - from.x)) / (to.x - from.x)]
                : [];
        }),
    );

// Its shape as the page draws it: the ink of a letter, when nothing else of it shows.
export const shapeOf = ({ body, width, ink }: Drawn): Shape => {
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

// Its top at `x` as it is drawn.
export const drawnAt = (piece: Drawn, x: number): number =>
    piece.traits.round ? topAt(piece, x) : topOf(shapeOf(piece), x);

export const isBeyond = (one: Point, other: Point, far: number): boolean =>
    Math.hypot(one.x - other.x, one.y - other.y) > far;

export const clamp = (x: number, from: number, to: number): number =>
    Math.max(from, Math.min(to, x));

// From where to where the middle of his hands can be on a piece: both are on it, or he holds its middle if
// it is too narrow for that. A disc falls away under them near its sides.
export const span = ({ body, traits }: Edge): { from: number; to: number } => {
    const { min, max } = body.bounds;
    const width = max.x - min.x;
    const inset = traits.round ? width / 4 : Math.min(HAND, width / 2);
    return { from: min.x + inset, to: max.x - inset };
};

// ... and he is in the page.
const nearestX = (piece: Edge, x: number, page: number): number => {
    const { from, to } = span(piece);
    const reach = MONKEY_WIDTH / 2;
    return clamp(clamp(x, from, to), reach, page - reach);
};

// The point of the pieces' top edges nearest to his hands, within `reach` of them.
export const nearestHold = <Piece extends Drawn>(
    pieces: readonly Piece[],
    hands: Point,
    reach: number,
    page: number,
): Hold<Piece> | undefined =>
    pieces
        .map((piece) => {
            const x = nearestX(piece, hands.x, page);
            const at = { x, y: drawnAt(piece, x) };
            return { piece, at, away: Math.hypot(x - hands.x, at.y - hands.y) };
        })
        .filter(({ away }) => away <= reach)
        .sort((a, b) => a.away - b.away)[0];
