import type { Point } from '../events/game_events';
import { drawnAt, HAND, span, type Drawn } from './holds';
import type { Grasp } from './strokes';

export interface Ledge extends Drawn {
    readonly id: number;
}

// A point of the page he can hold, and the piece that gives it.
export interface Grip extends Grasp {
    readonly id: number;
}

// A letter is drawn this much lower than the line at most.
export const INK = 26;
// A hand goes this much higher than the other, no more: his arms are short.
const HIGHER = 6;
// What he can hold: how high it is, at each x between two.
export interface Rail {
    readonly id: number;
    readonly from: number;
    readonly to: number;
    // Its ends, which his hands may go past.
    readonly left: number;
    readonly right: number;
    readonly at: (x: number) => number;
}

const byHeight = ({ y }: Point, tops: number[]): number | undefined =>
    tops
        .filter((top) => top >= y - HIGHER && top <= y + INK)
        .sort((a, b) => Math.abs(a - y) - Math.abs(b - y))[0];

// Each hand is on what is drawn there, further in when nothing is.
const handAt = (
    rails: readonly Rail[],
    at: Point,
    side: -1 | 1,
    apart: number,
): Point => {
    for (let far = apart; far > 0; far -= 3) {
        const x = at.x + side * far;
        const y = byHeight(
            at,
            rails.map((rail) => rail.at(x)),
        );
        if (y !== undefined) {
            return { x, y };
        }
    }
    return at;
};

export const gripOn = (
    rails: readonly Rail[],
    id: number,
    at: Point,
): Grip => ({
    id,
    at,
    hands: [handAt(rails, at, -1, HAND), handAt(rails, at, 1, HAND)],
});

export const railsOf = (ledges: readonly Ledge[]): Rail[] =>
    ledges.map((ledge) => ({
        id: ledge.id,
        ...span(ledge),
        left: ledge.body.bounds.min.x,
        right: ledge.body.bounds.max.x,
        at: (x): number => drawnAt(ledge, x),
    }));
