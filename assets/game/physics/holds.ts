import type { Body } from 'matter-js';
import type { Point } from '../events/game_events';
import { MONKEY_WIDTH } from './bodies';

// His hands on an edge, from the middle of the two to each.
const HAND = 18;

// A piece whose top he could hold: its body, as it hangs now.
export interface Edge {
    readonly body: Body;
    readonly traits: { readonly round: boolean };
}

export interface Hold<Piece extends Edge> {
    piece: Piece;
    at: Point;
    // How far it is from his hands.
    away: number;
}

// The top of a piece at `x` as it is drawn, leaning as it does. Nothing beside it.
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

export const isBeyond = (one: Point, other: Point, far: number): boolean =>
    Math.hypot(one.x - other.x, one.y - other.y) > far;

export const clamp = (x: number, from: number, to: number): number =>
    Math.max(from, Math.min(to, x));

// Both his hands are on it, at its middle if it is too narrow for that, and he is in the page. A disc
// falls away under them near its sides.
const nearestX = ({ body, traits }: Edge, x: number, page: number): number => {
    const { min, max } = body.bounds;
    const width = max.x - min.x;
    const inset = traits.round ? width / 4 : Math.min(HAND, width / 2);
    const reach = MONKEY_WIDTH / 2;
    return clamp(clamp(x, min.x + inset, max.x - inset), reach, page - reach);
};

// The point of the pieces' top edges nearest to his hands, within `reach` of them.
export const nearestHold = <Piece extends Edge>(
    pieces: readonly Piece[],
    hands: Point,
    reach: number,
    page: number,
): Hold<Piece> | undefined =>
    pieces
        .map((piece) => {
            const x = nearestX(piece, hands.x, page);
            const at = { x, y: topAt(piece, x) };
            return { piece, at, away: Math.hypot(x - hands.x, at.y - hands.y) };
        })
        .filter(({ away }) => away <= reach)
        .sort((a, b) => a.away - b.away)[0];
