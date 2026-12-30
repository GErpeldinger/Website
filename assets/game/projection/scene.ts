import type { Material } from './materials';
import type { Role } from './pen';
import type { Point, Polygon } from './vector';

// What a scene is made of: data, that says what is where. How it is drawn (dots, lines, glow) is
// the business of the shapes, and no code knows one scene from another. docs/hologram.md.
export interface Scene {
    camera: Camera;
    // The height of the floor, and how far from the eye the scene stops: the page's road is there.
    floor: number;
    road: number;
    colors: Record<string, Color>;
    objects: SceneObject[];
    // How the boxes that the page places by its road are drawn (meters.ts).
    meters?: Meters;
    // The line that carries the counts and the birds (hologram/line/).
    line?: Line;
    // What moves in it by itself, over the picture.
    life?: { squirrel: Habitat };
}

// A box with its lid, whose size is the page's, so in its pixels.
interface Meters {
    color: string;
    material: Material;
    // How far back their fronts are, and how deep they go.
    z: number;
    deep: number;
    lid: { high: number; over: number };
}

export interface Line {
    // The object it is: its pole, then its first wire.
    object: string;
    // The colors of a jolt: what glows, and what is white hot.
    glow: string;
    core: string;
    // The colors of a bird.
    birds: { body: string; back: string; throat: string };
    // Where one sits, as `x`, the first taken first.
    seats: [number, ...number[]];
    // Where they go when they leave it: things of the scene they can sit on, moved by `narrow` along `x` on a
    // narrow page as their object is, and points over the forest too far to be seen. `hangs` is how much of a
    // tail shows on one whose top is flat and near.
    perches: { name: string; at: Point; narrow?: number; hangs?: number }[];
    beyond: Point[];
}

// Where a small animal lives in the scene, and how it is drawn.
export interface Habitat {
    coat: string;
    belly: string;
    // How high it is when it sits up, in the scene's metres.
    tall: number;
    covers: Cover[];
    runs: [Run, ...Run[]];
}

// Something of the scene that hides it when it goes behind.
interface Cover {
    box: Box;
    narrow?: number;
}

// From one shelter to another: it comes out of the first point, and is gone at the last.
export interface Run {
    name: string;
    path: [Stop, Stop, ...Stop[]];
}

export interface Stop {
    at: Point;
    // How far it slides sideways in a narrow frame, as the object it is on.
    narrow?: number;
    // What it does there before it goes on.
    stay?: 'pause' | 'look' | 'nibble';
    // It gets there along a trunk.
    climbs?: boolean;
    // It is lost in the leaves there.
    lost?: boolean;
}

export interface Camera {
    eye: Point;
    yaw: number;
    // How far away is what stays put when the eye moves.
    focus: number;
}

export interface Color {
    light: string;
    // From 0, only a hint of it on the blue of the light, to 1, always in full.
    strength: number;
    // By day, foliage is drawn in matt color instead of light.
    plant?: boolean;
}

export interface SceneObject {
    name: string;
    color: string;
    at?: Point;
    // How far it slides sideways in a narrow frame, to stay in it.
    narrow?: number;
    // Someone can go and rest there.
    rest?: Rest;
    // The edges someone can hold on to, and stand on: each is a line of points, from left to right.
    holds?: (readonly [Point, Point, ...Point[]])[];
    shapes: Shape[];
}

// How to get to an object, and how to stay there. The way is on the floor, from the page's road, and
// the spot, where his soles are, is from the object's place.
export interface Rest {
    way: readonly [Pair, Pair, ...Pair[]];
    spot: Point;
    pose: 'sit';
}

export type Shape = { color?: string } & (
    | { kind: 'line'; points: Point[]; role: Role; mirror?: boolean }
    | ({ kind: 'face'; mirror?: boolean } & Face)
    | ({ kind: 'opening' } & Opening)
    | { kind: 'box'; corners: Box; role: Role; material: Material }
    | { kind: 'rake'; from: Point; to: Point; count: number; height: number }
    | { kind: 'ring'; center: Point; radius: number; role: Role }
    | { kind: 'pipe'; points: Point[]; radius: number }
    | ({ kind: 'pole' } & Pole)
    | ({ kind: 'wire'; role: Role } & Wire)
    | { kind: 'grille'; rows: Pair[]; z: number }
    | { kind: 'text'; text: string; at: Point; height: number }
    | { kind: 'sign'; text: string; box: Rectangle; z: number }
    | ({ kind: 'pine' } & Wood)
    | ({ kind: 'poplar' } & Wood)
    | ({ kind: 'bare' } & Wood)
    | { kind: 'ivy'; places: Clump[]; leaf: string; light: number }
    | ({ kind: 'hedge' } & Hedge)
    | { kind: 'ground'; sides: [Side, Side]; drive: string }
);

export type Pair = readonly [number, number];
export type Rectangle = readonly [
    left: number,
    bottom: number,
    right: number,
    top: number,
];
export type Box = readonly [number, number, number, number, number, number];
export type Tree = readonly [x: number, z: number, height: number];

// A flat surface, and what is cut out of it.
export interface Face {
    corners: Polygon;
    material: Material;
    holes?: Rectangle[];
    tone?: number;
}

// A window or a glazed door. Curtains have a pattern (`leaf`), and a window may have `bars`.
export interface Opening {
    frame: Rectangle;
    z: number;
    panes: number;
    material: Material;
    pane: string;
    leaf?: string;
    bars?: string;
}

// Not a `pipe`: nobody climbs it.
export interface Pole {
    foot: Point;
    height: number;
    radius: number;
}

// It hangs between its two ends, `sag` under the middle of them.
export interface Wire {
    from: Point;
    to: Point;
    sag: number;
}

// Trees of one kind.
interface Wood {
    places: Tree[];
    light: number;
}

// A side of the drive, from the back to the front.
export type Side = readonly [Pair, ...Pair[]];

// Several stems from one foot, each leaning to its own top.
export interface Clump {
    foot: Pair;
    stems: Pair[];
}

export interface Hedge {
    from: Pair;
    to: Pair;
    height: number;
    light: number;
}
