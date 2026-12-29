import type { Point } from '../events/game_events';
import type { Edge, Feet, RoofEdge } from './edges';
import { pointAt, seenFrom } from './roof_way';
import type { Perch } from './ways';

// A point is at a standing place this near it. In seconds, what each px off it costs.
export const NEAR = 40;
export const OFF = 0.05;
// Along a roof he looks for the place this often, in px of the road.
const LOOKS = 30;

// The place of a roof seen the nearest to a point of the page.
export const restOnRoof = (
    { rests }: Feet,
    { roof, eye }: RoofEdge,
    at: Point,
): { x: number; off: number } | undefined =>
    rests
        .flatMap(({ from, to }) => {
            // Its middle too, where he is sent.
            const count = 2 * Math.ceil((to - from) / LOOKS / 2) || 1;
            return Array.from(
                { length: count + 1 },
                (_, index) => from + ((to - from) * index) / count,
            );
        })
        .map((x) => {
            const seen = seenFrom(eye, pointAt(roof.line, x));
            return { x, away: Math.hypot(seen.x - at.x, seen.y - at.y) };
        })
        .filter(({ away }) => away <= NEAR)
        .sort((a, b) => a.away - b.away)
        .map(({ x, away }) => ({ x, off: away * OFF }))[0];

// The same on a roof, as it is seen on the page.
export const farPerches = (
    { feet, roof }: Edge,
    index: number,
    edges: readonly Edge[],
): Perch[] => {
    const same = edges.flatMap((each) =>
        each.roof && each.roof.roof.line === roof?.roof.line ? [each.roof] : [],
    );
    return feet && roof && same[0] === roof
        ? feet.rests.map(({ from, to }) => {
              const [left, middle, right] = [from, (from + to) / 2, to].map(
                  (x) => seenFrom(roof.eye, pointAt(roof.roof.line, x)),
              ) as [Point, Point, Point];
              return {
                  ...middle,
                  from: left.x,
                  to: right.x,
                  far: true,
                  by: same.map((each) => each.roof.by),
              };
          })
        : [];
};
