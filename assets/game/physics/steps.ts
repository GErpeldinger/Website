import type { Point } from '../events/game_events';
import type { Edge } from './edges';
import type { Grip } from './rails';

// The parts of a way: on his feet along what he stands on, a jump from there to a hold, from hold to hold by
// his arms, or by a jump when it is too far, onto his feet, down from them by his hands, and letting go. Another
// way to go is one more of them.
export type Step = { readonly seconds: number } & (
    | { type: 'walk'; x: number }
    | { type: 'leap' | 'reach' | 'spring' | 'lower'; to: Grip }
    | { type: 'rise'; soles: Point }
    | { type: 'drop'; soles?: Point }
    // To that part of the way onto a roof of the picture (`roof_way.ts`).
    | { type: 'roof'; id: string; part: number }
    | Out
);

// From there, out of the picture, onto an edge of the page.
export interface Out {
    type: 'out';
    to: Grip;
    soles: Point;
    // By his hands first, and not on his feet.
    taken: boolean;
}

// Where he is on an edge, and by what.
export interface Spot {
    readonly edge: Edge;
    readonly by: 'hands' | 'feet';
    readonly x: number;
}

export interface Link {
    readonly spot: Spot;
    readonly steps: readonly Step[];
}

// He is where he walks to this near it.
export const THERE = 10;
// Along what he stands on, in px per second.
const WALKS = 180;

export const walk = (from: number, to: number): Step[] =>
    Math.abs(from - to) > THERE
        ? [{ type: 'walk', x: to, seconds: Math.abs(from - to) / WALKS }]
        : [];

export const secondsOf = (steps: readonly Step[]): number =>
    steps.reduce((sum, { seconds }) => sum + seconds, 0);

export const quickest = (links: readonly Link[]): Link[] =>
    links.length === 0
        ? []
        : [
              links.reduce((best, link) =>
                  secondsOf(link.steps) < secondsOf(best.steps) ? link : best,
              ),
          ];
