// What the background shows him, if there is one: where he can go in it. The hologram draws it and
// answers for it; the game only asks, at each frame, as the picture follows the page's size. All of it is in
// his own px, from the page's corner: one of them is `scale` px of the page.

import type { Point } from '../events/game_events';

// How he holds himself where he rests.
export type RestPose = 'sit';

// A spot of the background as it lands on the page: where his soles are, how big he is there, from 1 on the
// road, and how far behind it that is.
export interface Spot {
    readonly x: number;
    readonly y: number;
    readonly size: number;
    readonly z: number;
}

export interface Place {
    // How long the way there is from the road, in the pixels of the road.
    readonly length: number;
    // Where he is on the way, from 0 on the road to 1, in front of where he rests.
    at(part: number): Spot;
    readonly rest: Spot;
    readonly pose: RestPose;
}

// A point in the pixels of the road: `x` and `y` as on the page, and how far it is behind it.
export interface Deep extends Point {
    readonly z: number;
}

// Where the page is looked at from: the point straight ahead, and how far the eye is from the road. What is
// `z` behind the page looks `focal / (focal + z)` as big.
export interface Eye {
    readonly center: number;
    readonly horizon: number;
    readonly focal: number;
}

interface Span {
    readonly from: number;
    readonly to: number;
}

// One move of a way up, from where the one before ends: up a pipe and onto an edge, along what he stands on, a hop
// from his feet to his feet on an object of the scene, or a leap to an edge that his hands take. `line` is that
// edge.
export type WayLink = { readonly to: Deep } & (
    | {
          readonly kind: 'pipe';
          readonly pipe: readonly Deep[];
          readonly line: readonly Deep[];
      }
    | { readonly kind: 'walk'; readonly line: readonly Deep[] }
    | {
          readonly kind: 'leap';
          readonly line: readonly Deep[];
          readonly on: string;
      }
    | { readonly kind: 'hop'; readonly on: string }
);

// A roof he gets onto, and one way to do it. A roof with several ways is as many of them.
export interface Roof {
    // Its edge, from left to right.
    readonly line: readonly Deep[];
    // What it is, and what the way goes by: always the same names for the same ones, at every size.
    readonly onto: string;
    readonly by: string;
    // Where he can leave the road for it, straight ahead, where he turns to go round what is in his way, and where
    // that takes him.
    readonly from: readonly Span[];
    readonly turns: readonly Deep[];
    readonly foot: Deep;
    readonly links: readonly WayLink[];
}

export interface Roofs {
    readonly eye: Eye;
    readonly all: readonly Roof[];
}

export interface Scenery {
    readonly names: readonly string[];
    readonly scale: number;
    // Where someone of his size can climb in it, as the picture is now.
    readonly roofs?: Roofs;
    // For someone this high on the road.
    place(name: string, height: number): Place | undefined;
    // The outlines, on the page, of what is in front of someone that far behind the road, whatever he does there.
    hiddenAt(z: number): readonly (readonly Point[])[];
}
