import type { Point } from '../events/game_events';
import { MONKEY_HEIGHT } from './bodies';
import { clamp } from './holds';

// One picture of him as he climbs, on the page: his middle, his two hands and his two feet, the left ones
// first, and how far under his body he is drawn.
export interface Posture {
    at: Point;
    hands: readonly [Point, Point];
    feet: readonly [Point, Point];
    sink: number;
}

// A move from one hold to the next: how he is once `part` of it is over (0 to 1).
export interface Stroke {
    steps: number;
    at: (part: number) => Posture;
    // In a flight, the part of it from which his hands are on what he goes for.
    takes?: number;
}

// Where his hands are on the page: the middle of the two, and each of them.
export interface Grasp {
    readonly at: Point;
    readonly hands: readonly [Point, Point];
}

// How far his hands are over his middle, both arms straight up: where the art draws them.
export const ARMS = 44;
const HALF = MONKEY_HEIGHT / 2;
// From his middle to each hand and foot: his arms down, up, and his legs hanging.
const DOWN: Point = { x: 16, y: 21 };
const UP: Point = { x: 18, y: -ARMS };
const LEGS: Point = { x: 7, y: 33 };
// An arm stretches this far from his middle, no more.
export const STRETCH = 66;
// What gravity adds to his speed at each step.
export const GRAVITY = 0.278;
// He jumps this high at ease, from his feet or from a hold to another: twice his height. As high as he can,
// from his feet and with a deep crouch first, as he does for his cigarette. And this far across: the higher,
// the less.
export const HOP_UP = 140;
const HIGHEST = 255;
export const LEAP = 250;
// Further across than this, he opens his arms on the way, and all the way from that.
const WIDE = 110;
const WIDEST = 195;
// A leap goes this far over what he takes, less when that is hardly higher than he is, and more as it is further.
const OVER = 12;
const LOW_OVER = 4;
// In a flight his arms go up for this many steps, and his hands take the hold from this part of it on, or later when
// it is still too far.
const RAISES = 12;
const TAKES = 0.7;
// He bends his knees first, for this many steps and by this much: deeper to go higher.
const CROUCH = 9;
const BENT = 8;
const DEEP = 21;
const LOW = 16;
// How long the rest takes, in steps: slow enough to be felt by nothing he passes (`shock.ts`).
const SLOWEST = 24;
const PACE = 0.5;
const PULL_UP = 66;
export const CLEAR = 0.5;

const mix = (from: number, to: number, part: number): number =>
    from + (to - from) * part;

const between = (from: Point, to: Point, part: number): Point => ({
    x: mix(from.x, to.x, part),
    y: mix(from.y, to.y, part),
});

// From 0 to 1 as `part` goes from `from` to `to`, slow at both ends.
export const ease = (part: number, from = 0, to = 1): number => {
    const x = clamp((part - from) / (to - from), 0, 1);
    return x * x * (3 - 2 * x);
};

// A pair of points on both sides of his middle.
const pair = (at: Point, { x, y }: Point): [Point, Point] => [
    { x: at.x - x, y: at.y + y },
    { x: at.x + x, y: at.y + y },
];

export const both = (
    from: readonly [Point, Point],
    to: readonly [Point, Point],
    part: number,
): [Point, Point] => [
    between(from[0], to[0], part),
    between(from[1], to[1], part),
];

// Where he hangs from there.
const under = ({ at }: Grasp): Point => ({ x: at.x, y: at.y + ARMS });

const backwards = ({ steps, at }: Stroke): Stroke => ({
    steps,
    at: (part) => at(1 - part),
});

const PARTS = Array.from({ length: 51 }, (_, index) => index / 50);

// How far a hand is from his shoulder, and where the shoulder is from his middle.
const SHOULDER: Point = { x: 15, y: 7 };
const ARM = 53;

const shoulder = (at: Point, side: 0 | 1): Point => ({
    x: at.x + (side === 0 ? -SHOULDER.x : SHOULDER.x),
    y: at.y + SHOULDER.y,
});

// A hand no further than his arm goes.
const atArm = (hand: Point, at: Point, side: 0 | 1): Point => {
    const from = shoulder(at, side);
    const far = Math.hypot(hand.x - from.x, hand.y - from.y);
    return between(from, hand, Math.min(1, ARM / far));
};

const isNear = (hand: Point, at: Point, side: 0 | 1): boolean => {
    const { x, y } = shoulder(at, side);
    return Math.hypot(hand.x - x, hand.y - y) <= ARM;
};

// Going sideways, he pulls himself up on the way by this much at most: his arms then reach further.
const LIFT = 24;

const moving = (from: Grasp, to: Grasp, part: number): Point => {
    const { x, y } = between(under(from), under(to), part);
    const aside = Math.abs(to.at.x - from.at.x);
    return {
        x,
        y: y - Math.min(LIFT, aside / 2) * Math.sin(part * Math.PI),
    };
};

// When the hand that goes first is on the next hold, and when the other leaves this one: each as its arm
// allows. Between two holds far apart, he swings with neither.
const reaches = (
    from: Grasp,
    to: Grasp,
    right: boolean,
): { takes: number; leaves: number; ends: number; held: boolean } => {
    const near = (hand: Point, side: 0 | 1, part: number): boolean =>
        isNear(hand, moving(from, to, part), side);
    const [first, second] = right ? ([1, 0] as const) : ([0, 1] as const);
    const takes = PARTS.find((part) => near(to.hands[first], first, part));
    const last = PARTS.findLast((part) =>
        near(from.hands[second], second, part),
    );
    const leaves = clamp(last ?? 0.5, 0.1, 0.8);
    const lands = PARTS.find((part) => near(to.hands[second], second, part));
    return {
        held: takes !== undefined && last !== undefined && takes <= last,
        takes: clamp(takes ?? 0.5, 0.3, 0.95),
        leaves,
        ends: clamp(lands ?? 1, leaves + 0.2, 1),
    };
};

// A foot on the edge his hands came from, once it is no higher than his hips, until his leg is straight.
const footOn = (loose: Point, at: Point, edge: number, late: number): Point => {
    const under = edge - at.y;
    const on = ease(under, late - 16, late);
    return {
        x: loose.x,
        y: mix(
            loose.y,
            at.y + clamp(under, 12, HALF),
            on * ease(HALF + 8 - under, 0, 8),
        ),
    };
};

const climbs = (from: Grasp, to: Grasp, right: boolean): Stroke => {
    const [here, there] = [under(from), under(to)];
    const { takes, leaves, ends } = reaches(from, to, right);
    const gap = Math.hypot(there.x - here.x, there.y - here.y);
    const aside =
        Math.sign(there.x - here.x) *
        Math.min(8, Math.abs(there.x - here.x) / 5);
    return {
        steps: Math.max(SLOWEST, Math.round(gap * PACE)),
        at: (part): Posture => {
            const gone = ease(part);
            const at = moving(from, to, gone);
            const first = ease(gone, Math.max(0, takes - 0.4), takes);
            const second = ease(gone, leaves, ends);
            const moved = right ? [second, first] : [first, second];
            const hands: [Point, Point] = [
                atArm(
                    between(from.hands[0], to.hands[0], moved[0] ?? 0),
                    at,
                    0,
                ),
                atArm(
                    between(from.hands[1], to.hands[1], moved[1] ?? 0),
                    at,
                    1,
                ),
            ];
            // His legs trail behind, one after the other.
            const swing = Math.sin(gone * Math.PI);
            const kick = Math.sin(gone * 2 * Math.PI) * (right ? 4 : -4);
            const [left, other] = pair(
                { x: at.x - aside * swing, y: at.y },
                LEGS,
            );
            left.y -= Math.max(0, kick);
            other.y += Math.min(0, kick);
            const edge = from.at.y;
            return {
                at,
                hands,
                feet: [
                    footOn(left, at, edge, right ? 14 : 24),
                    footOn(other, at, edge, right ? 24 : 14),
                ],
                sink: 0,
            };
        },
    };
};

// Going down is going up, the other way round.
const isDown = (from: Grasp, to: Grasp): boolean => to.at.y > from.at.y;

// Whether one of his hands is on one of the holds all the way.
export const isInReach = (from: Grasp, to: Grasp): boolean =>
    [true, false].every((right) =>
        isDown(from, to)
            ? reaches(to, from, right).held
            : reaches(from, to, right).held,
    );

// From one hold to another, a hand after the other: up, down or along.
export const reachFor = (from: Grasp, to: Grasp, right: boolean): Stroke =>
    isDown(from, to)
        ? backwards(climbs(to, from, right))
        : climbs(from, to, right);

// From an edge to his feet on it, his soles at a point where it is drawn `sink` lower: his chest over it,
// his elbows, a knee, then the other.
export const pullUp = (from: Grasp, soles: Point, sink: number): Stroke => {
    const here = under(from);
    const chest = { x: here.x, y: from.at.y - 6 };
    // Off the edge by a hair, or he would be in it.
    const stands = { x: soles.x, y: soles.y - HALF - CLEAR + sink };
    const edge = stands.y + HALF;
    return {
        steps: PULL_UP,
        at: (part): Posture => {
            const up = ease(part, 0, 0.45);
            const over = ease(part, 0.5, 0.95);
            const drawn = between(between(here, chest, up), stands, over);
            const loose = pair(drawn, LEGS);
            const settled = pair(drawn, { x: 6, y: HALF });
            const knee = ease(part, 0.4, 0.58);
            const other = ease(part, 0.66, 0.84);
            const lower = sink * over;
            return {
                at: { x: drawn.x, y: drawn.y - lower },
                hands: both(from.hands, pair(drawn, DOWN), ease(part, 0.8, 1)),
                feet: [
                    between(loose[0], { ...settled[0], y: edge }, other),
                    between(loose[1], { ...settled[1], y: edge }, knee),
                ],
                sink: lower,
            };
        },
    };
};

// The same, the other way.
export const letDown = (soles: Point, to: Grasp, sink: number): Stroke =>
    backwards(pullUp(to, soles, sink));

interface Flight {
    speed: Point;
    steps: number;
}

// From which step of a flight on his hands are on the hold: both arms are long enough by then.
const takenAt = (
    from: Point,
    { hands }: Grasp,
    { speed, steps }: Flight,
): number => {
    const first = PARTS.find((part) => {
        const at = flownTo(from, speed, part * steps);
        return (
            part >= TAKES &&
            hands.every((hand, side) => isNear(hand, at, side as 0 | 1))
        );
    });
    return (first ?? 1) * steps;
};

const flownTo = (from: Point, speed: Point, flown: number): Point => ({
    x: from.x + speed.x * flown,
    y: from.y + speed.y * flown + (GRAVITY * flown * flown) / 2,
});

// His arms in a flight, towards the hold until his hands are on it, or out like wings in a long one, and how far his
// legs trail then.
const wings = (
    at: Point,
    to: Grasp,
    { far, flown, takes }: { far: number; flown: number; takes: number },
): { arms: [Point, Point]; trail: number } => {
    const open =
        ease(Math.abs(far), WIDE, WIDEST) *
        Math.sin(clamp(flown / takes, 0, 1) * Math.PI);
    const hold: [Point, Point] = [
        atArm(to.hands[0], at, 0),
        atArm(to.hands[1], at, 1),
    ];
    return {
        arms: both(hold, pair(at, { x: 56, y: -20 }), open),
        trail: -12 * open * Math.sign(far),
    };
};

// He leaves from about where he meant to: he can do this much more than he counts on.
const SPARE = 1.1;

// How he leaves to pass by a point: undefined when no leap of his does.
export const flightTo = (
    from: Point,
    to: Point,
    most = SPARE,
): Flight | undefined => {
    const [across, rise] = [to.x - from.x, from.y - to.y];
    const over = clamp(LOW_OVER + rise / 8, LOW_OVER, OVER);
    const top = Math.max(rise, 0) + over + Math.abs(across) / 4;
    const y = Math.sqrt(2 * GRAVITY * top);
    const steps = y / GRAVITY + Math.sqrt((2 * (top - rise)) / GRAVITY);
    const x = across / steps;
    return (Math.max(0, rise) / HIGHEST) ** 2 + (across / LEAP) ** 2 <= most
        ? { speed: { x, y: -y }, steps }
        : undefined;
};

// From his feet, his middle at a point, up to a hold. `sink`: what he stands on is drawn that much lower.
// `gathers`: for how many steps he crouches first.
export const leapTo = (
    from: Point,
    to: Grasp,
    sink: number,
    gathers?: number,
): Stroke | undefined => {
    const flight = flightTo(from, under(to));
    if (!flight) {
        return undefined;
    }
    const { speed } = flight;
    const isHigh = from.y - under(to).y > HOP_UP;
    const [bends, bent] = isHigh ? [DEEP, LOW] : [CROUCH, BENT];
    const crouch = gathers ?? bends;
    const steps = crouch + Math.round(flight.steps);
    const takes = takenAt(from, to, flight);
    const ground = pair({ x: from.x, y: from.y + sink }, { x: 6, y: HALF });
    return {
        steps,
        takes: (crouch + (takes / flight.steps) * (steps - crouch)) / steps,
        at: (part): Posture => {
            const step = part * steps;
            const crouched = Math.min(1, step / crouch);
            const flown =
                (Math.max(0, step - crouch) * flight.steps) / (steps - crouch);
            const at = flownTo(from, speed, flown);
            const lower =
                sink * (1 - ease(flown, 0, 10)) +
                bent * Math.sin(crouched * Math.PI);
            const drawn = { x: at.x, y: at.y + lower };
            const raised = ease(flown, 0, Math.min(RAISES, takes));
            const swung = pair(drawn, {
                x: DOWN.x + 3 * crouched,
                y: DOWN.y - 4 * crouched,
            });
            const last = ease(flown, flight.steps - 8, flight.steps);
            const { arms, trail } = wings(drawn, to, {
                far: speed.x * flight.steps,
                flown,
                takes,
            });
            return {
                at,
                hands: both(swung, arms, raised),
                feet:
                    flown > 0
                        ? both(
                              pair(
                                  { x: drawn.x + trail, y: drawn.y },
                                  { x: 5, y: HALF + 3 },
                              ),
                              pair(drawn, LEGS),
                              last,
                          )
                        : ground,
                sink: lower,
            };
        },
    };
};

// Both hands leave a hold for one too far for his arms, after a pull.
export const springTo = (from: Grasp, to: Grasp): Stroke | undefined => {
    const [here, there] = [under(from), under(to)];
    const flight = flightTo(here, there);
    if (!flight) {
        return undefined;
    }
    const { speed } = flight;
    const steps = CROUCH + Math.round(flight.steps);
    const takes = takenAt(here, to, flight);
    return {
        steps,
        takes: (CROUCH + (takes / flight.steps) * (steps - CROUCH)) / steps,
        at: (part): Posture => {
            const step = part * steps;
            const pulled = Math.min(1, step / CROUCH);
            const flown =
                (Math.max(0, step - CROUCH) * flight.steps) / (steps - CROUCH);
            const at = {
                x: here.x + speed.x * flown,
                y:
                    here.y +
                    speed.y * flown +
                    (GRAVITY * flown * flown) / 2 +
                    BENT * Math.sin(pulled * Math.PI),
            };
            const opened = ease(flown, 0, Math.min(8, takes));
            const { arms, trail } = wings(at, to, {
                far: speed.x * flight.steps,
                flown,
                takes,
            });
            const [left, right] = both(from.hands, arms, opened);
            // His knees come up, then he swings under the hold.
            const tucked = Math.sin(
                clamp(flown / flight.steps, 0, 1) * Math.PI,
            );
            return {
                at,
                hands: [atArm(left, at, 0), atArm(right, at, 1)],
                feet: pair(
                    { x: at.x + trail, y: at.y },
                    { x: LEGS.x, y: LEGS.y - 9 * tucked },
                ),
                sink: 0,
            };
        },
    };
};

// From a hold he drops on his feet on an edge under him.
export const dropTo = (from: Grasp, soles: Point): Stroke => {
    const here = under(from);
    // Off the edge by a hair, as when he pulls himself up: at it, he would pass through. Let go of with his feet
    // under it, he hops up to it.
    const fall = soles.y - HALF - CLEAR - here.y;
    const steps = Math.max(
        12,
        Math.round(Math.sqrt((2 * Math.abs(fall)) / GRAVITY)),
    );
    return {
        steps,
        at: (part): Posture => {
            const at = {
                x: mix(here.x, soles.x, part),
                y: here.y + fall * part * part,
            };
            const hands = both(from.hands, pair(at, UP), ease(part, 0, 0.3));
            return {
                at,
                hands: both(
                    [atArm(hands[0], at, 0), atArm(hands[1], at, 1)],
                    pair(at, DOWN),
                    ease(part, 0.5, 1),
                ),
                feet: pair(at, LEGS),
                sink: 0,
            };
        },
    };
};

// In the air, his arms go up.
export const armsUp = (middle: Point): Grasp => ({
    at: { x: middle.x, y: middle.y - ARMS },
    hands: pair(middle, UP),
});

// Let go of in the air, he throws his hands at a hold near him, and comes to hang from it.
export const snatch = (middle: Point, to: Grasp): Stroke => {
    const there = under(to);
    const far = Math.hypot(there.x - middle.x, there.y - middle.y);
    return {
        steps: 14 + Math.round(far / 6),
        at: (part): Posture => {
            const at = between(middle, there, ease(part, 0.2, 1));
            const hands = both(
                pair(middle, DOWN),
                to.hands,
                ease(part, 0, 0.6),
            );
            return {
                at,
                hands: [atArm(hands[0], at, 0), atArm(hands[1], at, 1)],
                feet: pair(at, LEGS),
                sink: 0,
            };
        },
    };
};

// How long a move takes, in seconds: over a distance in px, or the steps of a flight.
export const durationOf = (
    move: 'reach' | 'leap' | 'rise',
    of: number,
): number => {
    const steps = {
        reach: Math.max(SLOWEST, of * PACE),
        leap: CROUCH + of,
        rise: PULL_UP,
    }[move];
    return steps / 60;
};
