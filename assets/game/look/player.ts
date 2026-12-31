import type { Point } from '../events/game_events';

// The two ends of the row of cards he plays, from his middle.
export interface Row {
    readonly from: number;
    readonly to: number;
}

// How he is drawn as he plays, in his art.
export interface Player {
    // How far his seat slides, in px, and how much he turns round it, in degrees.
    readonly seat: number;
    readonly turn: number;
    // Where his palms go, the left one first, turned as he is.
    readonly hands: readonly [Point, Point];
}

const MIDDLE = 28;
// He turns round this, just under the top edge of the cards.
const SEAT = 60;
// For each px the middle of the row is off his own.
const SLIDES = 0.8;
const TURNS = 0.42;
// His palms are over the ends of the row, a little outside.
const HAND = { past: 3, y: 66 };

// He sways with the row: his seat follows its middle a little, he turns with it, and his hands stay on its ends.
export const playerOf = ({ from, to }: Row): Player => {
    const middle = (from + to) / 2;
    const seat = middle * SLIDES;
    const turn = middle * TURNS;
    const angle = (turn * Math.PI) / 180;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const hand = (end: number): Point => {
        const [x, y] = [end - seat, HAND.y - SEAT];
        return { x: MIDDLE + x * cos + y * sin, y: SEAT + y * cos - x * sin };
    };
    return {
        seat,
        turn,
        hands: [hand(from - HAND.past), hand(to + HAND.past)],
    };
};
