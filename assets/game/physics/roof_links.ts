import type { Edge, Feet, Hands, RoofEdge } from './edges';
import { clamp } from './holds';
import { isTaken, secondsOut } from './leap_out';
import { doorOf, passOver, RoofWay } from './roof_way';
import type { Pace } from '../ports/monkey';
import {
    quickest,
    THERE,
    walk,
    type Link,
    type Spot,
    type Step,
} from './steps';
import { durationOf, LEAP } from './strokes';

// He looks for where to jump from this often along a roof, in px of the road.
const APART = 28;
// What the leap costs him besides its time, in seconds, and more as it is longer.
const EFFORT = 1;
const FAR = 1.2;

export const alongRoof = (
    { index, way }: RoofEdge,
    x: number,
    to: number,
    pace: Pace,
): Step[] => {
    const [from, part] = [way.partAt(x), way.partAt(to)];
    return Math.abs(x - to) > THERE
        ? [
              {
                  type: 'roof',
                  index,
                  part,
                  seconds: way.secondsOf(from, part, pace),
              },
          ]
        : [];
};

// The way there from the road, and back: he can't leave it but by its ends.
export const upOnto = (
    spot: Spot,
    to: Edge & { roof: RoofEdge },
    road: Edge,
    pace: Pace,
): Link[] => {
    const { roof, index, eye } = to.roof;
    const door = doorOf(roof, spot.x);
    const way = new RoofWay(roof, eye, door);
    const legs = Array.from({ length: way.top }, (_, leg): Step => ({
        type: 'roof',
        index,
        part: leg + 1,
        seconds: way.secondsOf(leg, leg + 1, pace),
    }));
    return spot.edge === road
        ? [
              {
                  spot: { edge: to, by: 'feet', x: way.xAt(way.top) },
                  steps: [...walk(spot.x, door), ...legs],
              },
          ]
        : [];
};

export const backDown = (
    { edge: { roof }, x }: Spot,
    road: Edge & { feet: Feet },
    pace: Pace,
): Link[] => {
    if (!roof) {
        return [];
    }
    const door = doorOf(roof.roof, (road.feet.from + road.feet.to) / 2);
    const way = new RoofWay(roof.roof, roof.eye, door);
    return [
        {
            spot: { edge: road, by: 'feet', x: door },
            steps: [
                {
                    type: 'roof',
                    index: roof.index,
                    part: 0,
                    seconds: way.secondsOf(way.partAt(x), 0, pace),
                },
            ],
        },
    ];
};

// From a roof to another one, where the way to that one passes by it.
export const onwardTo = (
    { edge: { roof: from }, x }: Spot & { edge: { roof: RoofEdge } },
    to: Edge & { roof: RoofEdge },
    pace: Pace,
): Link[] => {
    const { index, way } = to.roof;
    const part = passOver(from, to.roof, from.way.partAt(x));
    return part === undefined
        ? []
        : [
              {
                  spot: { edge: to, by: 'feet', x: way.xAt(way.top) },
                  steps: [
                      {
                          type: 'roof',
                          index,
                          part: way.top,
                          seconds: way.secondsOf(part, way.top, pace),
                      },
                  ],
              },
          ];
};

export const outOf = (
    spot: Spot & { edge: { roof: RoofEdge } },
    feet: Feet,
    to: Edge & { hands: Hands; feet: Feet },
    pace: Pace,
): Link[] => {
    const links: Link[] = [];
    const jump = (start: number): void => {
        const x = clamp(
            clamp(start, to.feet.from, to.feet.to),
            to.hands.from,
            to.hands.to,
        );
        const from = { x: start, y: feet.at(start) };
        const edge = { x, y: to.hands.at(x) };
        const flies = secondsOut(from, edge);
        if (flies === undefined) {
            return;
        }
        const soles = { x, y: to.feet.at(x) };
        const taken = isTaken(from, edge);
        const [rise, far] = [Math.max(0, from.y - edge.y), x - start];
        links.push({
            spot: { edge: to, by: 'feet', x },
            steps: [
                ...alongRoof(spot.edge.roof, spot.x, start, pace),
                {
                    type: 'out',
                    to: to.hands.grip(x),
                    soles,
                    taken,
                    seconds:
                        flies +
                        EFFORT +
                        FAR * ((rise ** 2 + far ** 2) / LEAP ** 2) +
                        (taken ? durationOf('rise', 0) / 2 : 0.2),
                },
            ],
        });
    };
    for (let start = feet.from; start <= feet.to; start += APART) {
        jump(start);
    }
    return quickest(links);
};
