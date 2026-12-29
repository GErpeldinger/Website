import type { Point } from '../events/game_events';
import type { Deep } from '../ports/scenery';
import { MONKEY_HEIGHT } from './bodies';
import type { Stage } from './roof_way';
import { both, CLEAR, ease, GRAVITY, pullUp } from './strokes';
import type { Grasp, Stroke } from './strokes';

// He gathers himself for so many steps, wiggling, and lowers his hips by this much.
const GATHERS = 24;
const DEEP = 17;
const WIGGLES = 3;
const SWAY = 2.5;
// He rises this much over his feet at most, and goes this far aside.
const HIGHEST = 320;
const ASIDE = 300;
// He passes this far over where he lands.
const OVER = 14;
// He grows as he comes: in fewer steps, it would be a jolt.
const SHORTEST = 46;
const HALF = MONKEY_HEIGHT / 2;
// His chest comes this much over an edge that he takes by his hands.
const CHEST = 6;
// The rest of a pull-up is from his chest over the edge on.
const FROM_CHEST = 0.45;
// He bends his knees as he lands on his feet, for so many steps and by this much.
const LANDS = 14;
const BENT = 13;

// From a roof of the picture to an edge of the page.
export interface LeapOut {
    readonly steps: number;
    readonly at: (part: number) => Stage;
}

const pair = (
    { x, y }: Point,
    across: number,
    down: number,
): [Point, Point] => [
    { x: x - across, y: y + down },
    { x: x + across, y: y + down },
];

// An edge over his feet is taken by the hands, from behind. On one under them, he lands.
export const isTaken = (
    from: Pick<Point, 'y'>,
    edge: Pick<Point, 'y'>,
): boolean => edge.y < from.y;

const middleAt = (edge: Point, taken: boolean): Point => ({
    x: edge.x,
    y: taken ? edge.y - CHEST : edge.y - HALF - CLEAR,
});

// How fast he leaves the roof, upwards, and how many steps he flies. Undefined when it is too high, or too far
// aside.
const flightOut = (
    from: Point,
    edge: Point,
    taken = isTaken(from, edge),
): { up: number; steps: number } | undefined => {
    const rise = from.y - HALF - middleAt(edge, taken).y;
    if (from.y - edge.y > HIGHEST || Math.abs(edge.x - from.x) > ASIDE) {
        return undefined;
    }
    const stepsBy = (top: number): number =>
        Math.sqrt((2 * top) / GRAVITY) +
        Math.sqrt((2 * (top - rise)) / GRAVITY);
    let top = Math.max(rise, 0) + OVER;
    // Stryker disable next-line EqualityOperator: no height takes exactly that long
    while (stepsBy(top) < SHORTEST) {
        top += OVER;
    }
    return { up: Math.sqrt(2 * GRAVITY * top), steps: stepsBy(top) };
};

// How long it takes, in seconds, up to his landing.
export const secondsOut = (from: Point, edge: Point): number | undefined => {
    const flight = flightOut(from, edge);
    return flight && (GATHERS + flight.steps) / 60;
};

// He crouches, looks at it, and jumps towards us: an ordinary jump, in depth.
export const leapOut = (
    from: Deep,
    to: Grasp,
    soles: Point,
): LeapOut | undefined => {
    const taken = isTaken(from, to.at);
    const edge = { x: soles.x, y: taken ? to.at.y : soles.y };
    const flight = flightOut(from, edge, taken);
    if (!flight) {
        return undefined;
    }
    const middle = { x: from.x, y: from.y - HALF };
    const end = middleAt(edge, taken);
    const last = taken ? to.hands : pair(end, 34, -16);
    return {
        steps: GATHERS + flight.steps,
        at: (part): Stage => {
            const step = part * (GATHERS + flight.steps);
            const flown = Math.max(0, step - GATHERS);
            const gone = flown / flight.steps;
            const ready = Math.min(1, step / GATHERS);
            const low =
                DEEP * ease(ready, 0, 0.45) * (1 - ease(ready, 0.85, 1));
            const sway =
                SWAY *
                Math.sin(ready * WIGGLES * 2 * Math.PI) *
                Math.sin(ready * Math.PI);
            const at = {
                x: middle.x + (end.x - middle.x) * gone + sway,
                y:
                    middle.y +
                    low -
                    flight.up * flown +
                    (GRAVITY * flown * flown) / 2,
            };
            // His arms swing back as he crouches, then up, and out as he comes.
            const back = both(
                pair(at, 16, 21),
                pair(at, 24, 12),
                ease(ready, 0, 0.6),
            );
            const wide = both(
                pair(at, 18, -42),
                pair(at, 42, -26),
                ease(gone, 0.2, 0.6),
            );
            const arms = both(back, wide, ease(gone, 0, 0.18));
            const hands = both(arms, last, ease(gone, taken ? 0.8 : 0.7, 1));
            // On the roof, his feet stay where they are.
            const ground = pair({ x: from.x, y: from.y }, 7, 0);
            const tucked = pair(at, 13, 25);
            const flying = both(
                pair(at, 6, HALF + 2),
                tucked,
                ease(gone, 0.05, 0.4),
            );
            const feet = both(
                flying,
                pair(at, 7, HALF - 1),
                ease(gone, 0.75, 1),
            );
            return {
                soles: { x: at.x, y: at.y + HALF, z: from.z * (1 - gone) },
                walks: false,
                posture: {
                    at,
                    hands,
                    feet: flown > 0 ? feet : ground,
                    sink: 0,
                },
            };
        },
    };
};

// He is there, in front of the page: over the edge he has taken, and onto it, or on his feet on it, his knees
// bent.
export const arrive = (
    to: Grasp,
    soles: Point,
    { sink, taken }: { sink: number; taken: boolean },
): Stroke => {
    if (taken) {
        const { steps, at } = pullUp(to, soles, sink);
        return {
            steps: Math.round(steps * (1 - FROM_CHEST)),
            at: (part) => at(FROM_CHEST + (1 - FROM_CHEST) * part),
        };
    }
    return {
        steps: LANDS,
        at: (part): ReturnType<Stroke['at']> => {
            const lower =
                sink * ease(part, 0, 0.5) + BENT * Math.sin(part * Math.PI);
            const at = { x: soles.x, y: soles.y - HALF - CLEAR };
            const drawn = { x: at.x, y: at.y + lower };
            return {
                at,
                hands: both(
                    pair(drawn, 34, -16),
                    pair(drawn, 16, 21),
                    ease(part),
                ),
                feet: pair(
                    { x: at.x, y: at.y + sink * ease(part, 0, 0.5) },
                    7,
                    HALF,
                ),
                sink: lower,
            };
        },
    };
};
