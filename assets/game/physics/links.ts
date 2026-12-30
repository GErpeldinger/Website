import {
    TALL,
    type Edge,
    type Feet,
    type Hands,
    type RoofEdge,
    type Span,
} from './edges';
import { clamp } from './holds';
import { MONKEY_WIDTH } from './bodies';
import type { Pace } from '../ports/monkey';
import { EDGE } from './places';
import type { Grip } from './rails';
import { alongRoof, backDown, onwardTo, outOf, upOnto } from './roof_links';
import { quickest, walk, type Link, type Spot, type Step } from './steps';
import {
    durationOf,
    flightTo,
    HOP_UP,
    isInReach,
    LEAP,
    type Grasp,
} from './strokes';

// Along an edge, one hand after the other, this far at a time.
const STRIDE = 60;
const SAME = 4;
// What is lower than this over his soles is no hold for a leap.
const LOWEST = 25;
// What an effort costs him besides its time, in seconds: a leap, the more the longer it is, so that two small
// ones beat a big one; one higher than twice himself; and a long fall.
const LEAPS = 0.3;
const FAR = 1.2 / 215 ** 2;
const HIGH = 1.5;
const FALLS = 2;
const LONG_FALL = 140;
const FALL_SECONDS = 0.7;

// The edges of a page, and its road.
interface Place {
    readonly edges: readonly Edge[];
    readonly road: Edge & { feet: Feet };
}

const across = (from: Grasp, to: Grasp): number =>
    Math.hypot(to.at.x - from.at.x, to.at.y - from.at.y);

const reachTo = (from: Grasp, to: Grip): Step => ({
    type: 'reach',
    to,
    seconds: durationOf('reach', across(from, to)),
});

// Hand over hand to a point of the same edge.
const shuffle = (hands: Hands, from: number, to: number): Step[] => {
    const count = Math.ceil((Math.abs(to - from) - SAME) / STRIDE);
    let last = hands.grip(from);
    return Array.from({ length: Math.max(0, count) }, (_, index) => {
        const next = hands.grip(from + ((to - from) * (index + 1)) / count);
        const step = reachTo(last, next);
        last = next;
        return step;
    });
};

// Along the edge he is on.
export const goAlong = (
    { edge, by, x }: Spot,
    to: number,
    pace: Pace = 'run',
): readonly Step[] => {
    if (edge.roof) {
        return alongRoof(edge.roof, x, to, pace);
    }
    if (by === 'feet') {
        return walk(x, to);
    }
    return edge.hands ? shuffle(edge.hands, x, to) : [];
};

const middle = ({ from, to }: Span): number => (from + to) / 2;

// From where on an edge he leaves for another, and where he gets to: straight from where he is if it is over
// him, or else where they are nearest, or from the top of what is round.
const crossings = (
    from: Span,
    to: Span,
    x: number,
): readonly (readonly [number, number])[] => {
    const near = clamp(x, from.from, from.to);
    const leaves = clamp(clamp(near, to.from, to.to), from.from, from.to);
    const crest = middle(from);
    const starts = new Set(
        [leaves, near, crest, (leaves + crest) / 2].map(Math.round),
    );
    return [...starts].map((each) => {
        const start = clamp(each, from.from, from.to);
        return [start, clamp(start, to.from, to.to)];
    });
};

// Too far apart for any of his moves: it only saves the time to work them out.
const isFar = (from: Span, to: Span): boolean =>
    // Stryker disable next-line all: the moves themselves say the same, more slowly
    Math.max(to.from - from.to, from.from - to.to) > LEAP;

const effort = (rise: number, far: number): number =>
    LEAPS +
    FAR * (Math.max(0, rise) ** 2 + far ** 2) +
    (rise > HOP_UP ? HIGH : 0);

const leapSeconds = (
    rise: number,
    far: number,
    tall: boolean,
): number | undefined => {
    const flight = flightTo({ x: 0, y: 0 }, { x: far, y: -rise }, 1);
    return flight && (tall || rise <= HOP_UP)
        ? durationOf('leap', flight.steps) + effort(rise, far)
        : undefined;
};

const leapsTo = (
    { edge, x }: Spot,
    feet: Feet,
    to: Edge & { hands: Hands },
    tall: boolean,
): Link[] =>
    crossings(feet, to.hands, x).flatMap(([start, lands]): Link[] => {
        const under = feet.at(start);
        const y = to.hands.at(lands);
        const seconds =
            y < under - LOWEST
                ? leapSeconds(under - TALL - y, lands - start, tall)
                : undefined;
        return seconds === undefined
            ? []
            : [
                  {
                      spot: { edge: to, by: 'hands', x: lands },
                      steps: [
                          ...goAlong({ edge, by: 'feet', x }, start),
                          { type: 'leap', to: to.hands.grip(lands), seconds },
                      ],
                  },
              ];
    });

const byHands = (
    { edge, x }: Spot,
    hands: Hands,
    to: Edge & { hands: Hands },
): Link[] =>
    crossings(hands, to.hands, x).flatMap(([start, lands]): Link[] => {
        const rise = hands.at(start) - to.hands.at(lands);
        const far = Math.hypot(rise, lands - start);
        const flies = leapSeconds(rise, lands - start, false);
        const from = hands.grip(start);
        const goal = to.hands.grip(lands);
        const step: Step | undefined = isInReach(from, goal)
            ? reachTo(from, goal)
            : flies === undefined || rise < -LONG_FALL
              ? undefined
              : { type: 'spring', to: goal, seconds: flies };
        return step && far >= SAME
            ? [
                  {
                      spot: { edge: to, by: 'hands', x: lands },
                      steps: [
                          ...goAlong({ edge, by: 'hands', x }, start),
                          step,
                      ],
                  },
              ]
            : [];
    });

// Onto his feet on the edge he holds, and down from them by his hands.
const turnOver = (spot: Spot): Link[] => {
    const { edge, by, x } = spot;
    const { feet, hands } = edge;
    if (!feet || !hands) {
        return [];
    }
    const seconds = durationOf('rise', 0);
    const [own, other] = by === 'feet' ? [feet, hands] : [hands, feet];
    const at = clamp(x, other.from, other.to);
    const steps = goAlong(spot, clamp(at, own.from, own.to));
    if (by === 'feet') {
        return [
            {
                spot: { edge, by: 'hands', x: at },
                steps: [
                    ...steps,
                    { type: 'lower', to: hands.grip(at), seconds },
                ],
            },
        ];
    }
    return [
        {
            spot: { edge, by: 'feet', x: at },
            steps: [
                ...steps,
                {
                    type: 'rise',
                    soles: { x: at, y: feet.at(at) },
                    seconds,
                },
            ],
        },
    ];
};

const dropSeconds = (fall: number): number =>
    FALL_SECONDS + Math.max(0, fall) / 600 + (fall > LONG_FALL ? FALLS : 0);

const isOver = (one: Span, other: Span): boolean =>
    one.from <= other.to && one.to >= other.from;

// Falling this near where he can stand on a piece, he lands on it.
const LANDS = MONKEY_WIDTH / 2 + EDGE;

// The nearest point of `from` with nothing to land on between his feet and the road: undefined when there is none.
const clearOf = (
    from: Hands | Feet,
    soles: number,
    others: readonly Edge[],
    x: number,
): number | undefined => {
    const under = others.flatMap(({ feet }) =>
        feet && feet.at(x) > soles
            ? [{ from: feet.from - LANDS, to: feet.to + LANDS }]
            : [],
    );
    return [x, ...under.flatMap(({ from: left, to: right }) => [left, right])]
        .filter(
            (each) =>
                each >= from.from &&
                each <= from.to &&
                !under.some((span) => each > span.from && each < span.to),
        )
        .sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0];
};

// Onto what is under his hands, or from what is so low that his feet would touch the road before his arms are
// straight.
const drops = (
    spot: Spot,
    to: Edge & { feet: Feet },
    { edges, road }: Place,
): Link[] => {
    const { edge, by, x } = spot;
    const from = edge[by];
    if (!from || !isOver(from, to.feet)) {
        return [];
    }
    const hangs = by === 'hands' ? TALL : 0;
    const near = clamp(clamp(x, to.feet.from, to.feet.to), from.from, from.to);
    const start =
        to === road ? clearOf(from, from.at(near) + hangs, edges, near) : near;
    if (start === undefined) {
        return [];
    }
    const soles = { x: start, y: to.feet.at(start) };
    const fall = soles.y - from.at(start) - hangs;
    return fall > 0 && (by === 'hands' || (to === road && fall < TALL + 20))
        ? [
              {
                  spot: { edge: to, by: 'feet', x: start },
                  steps: [
                      ...goAlong(spot, start),
                      {
                          type: 'drop',
                          ...(to !== road && { soles }),
                          seconds: dropSeconds(fall),
                      },
                  ],
              },
          ]
        : [];
};

const hasHands = (edge: Edge): edge is Edge & { hands: Hands } =>
    edge.hands !== undefined;
const hasFeet = (edge: Edge): edge is Edge & { feet: Feet } =>
    edge.feet !== undefined;

const isRoof = (edge: Edge): edge is Edge & { roof: RoofEdge } =>
    edge.roof !== undefined;
const canLandOn = (edge: Edge): edge is Edge & { feet: Feet; hands: Hands } =>
    !isRoof(edge) && hasFeet(edge) && hasHands(edge);

// What he can do from there, the best of each kind to each edge. `tall`: he may jump higher than twice
// himself.
export const linksFrom = (
    spot: Spot,
    { edges, road }: Place,
    { tall, pace }: { tall: boolean; pace: Pace },
): Link[] => {
    const { edge, by } = spot;
    if (edge.roof) {
        const { feet, roof } = edge;
        const here = { ...spot, edge: { ...edge, roof } };
        return feet
            ? [
                  ...(tall
                      ? edges
                            .filter(canLandOn)
                            .flatMap((to) => outOf(here, feet, to, pace))
                      : []),
                  ...edges
                      .filter(isRoof)
                      .flatMap((to) => onwardTo(here, to, pace)),
                  ...backDown(spot, road, pace),
              ]
            : [];
    }
    const others = edges.filter((each) => !each.roof);
    const { feet, hands } = edge;
    const up = others.filter(hasHands).flatMap((to): Link[] => {
        if (by === 'feet') {
            return feet ? quickest(leapsTo(spot, feet, to, tall)) : [];
        }
        return hands && !isFar(hands, to.hands)
            ? quickest(byHands(spot, hands, to))
            : [];
    });
    const down = [...others, road]
        .filter(hasFeet)
        .flatMap((to) => quickest(drops(spot, to, { edges: others, road })));
    return [
        ...up,
        ...turnOver(spot),
        ...down,
        ...edges.filter(isRoof).flatMap((to) => upOnto(spot, to, road, pace)),
    ];
};
