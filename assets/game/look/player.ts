import type { Point } from '../events/game_events';

// The two ends of the row of cards he plays, from his middle.
export interface Row {
    readonly from: number;
    readonly to: number;
}

type Arm = readonly [shoulder: Point, elbow: Point, hand: Point];

// How he is drawn as he plays, in his art.
export interface Player {
    // How far his seat slides, in px, and how much he turns round it, in degrees.
    readonly seat: number;
    readonly turn: number;
    readonly arms: readonly [Arm, Arm];
}

const MIDDLE = 28;
// He turns round this, just under the top edge of the cards.
const SEAT = 60;
// For each px the middle of the row is off his own.
const SLIDES = 0.55;
const TURNS = 0.42;
const SHOULDER = { aside: 13, y: 43 };
// His palms are over the ends of the row, a little outside.
const HAND = { past: 3, y: 67 };
// An arm is this long, and stretches rather than let go. His elbow is this far along it.
const ARM = 47;
const STRETCH = 1.03;
const ELBOW = { along: 0.62, out: 0.8 };

const armOf = (shoulder: Point, hand: Point, side: -1 | 1): Arm => {
    const [dx, dy] = [hand.x - shoulder.x, hand.y - shoulder.y];
    const span = Math.hypot(dx, dy);
    const half = Math.max(ARM, span * STRETCH) / 2;
    const out =
        (side * ELBOW.out * Math.sqrt(half ** 2 - (span / 2) ** 2)) / span;
    return [
        shoulder,
        {
            x: shoulder.x + dx * ELBOW.along + dy * out,
            y: shoulder.y + dy * ELBOW.along - dx * out,
        },
        hand,
    ];
};

// He sways with the row: his seat follows its middle a little, he turns with it, and his arms go where its
// ends are.
export const playerOf = ({ from, to }: Row): Player => {
    const middle = (from + to) / 2;
    const seat = middle * SLIDES;
    const turn = middle * TURNS;
    const angle = (turn * Math.PI) / 180;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const arm = (side: -1 | 1, end: number): Arm => {
        const [x, y] = [side * SHOULDER.aside, SHOULDER.y - SEAT];
        return armOf(
            {
                x: MIDDLE + seat + x * cos - y * sin,
                y: SEAT + x * sin + y * cos,
            },
            { x: MIDDLE + end + side * HAND.past, y: HAND.y },
            side,
        );
    };
    return { seat, turn, arms: [arm(-1, from), arm(1, to)] };
};
