// Metres: x to the right, y up from the floor, z away from the eye.
export type Point = readonly [x: number, y: number, z: number];

// The corners of a convex surface, from its lower left one, counterclockwise.
export type Polygon = readonly [Point, Point, Point, ...Point[]];

export const add = (a: Point, b: Point): Point => [
    a[0] + b[0],
    a[1] + b[1],
    a[2] + b[2],
];

export const subtract = (a: Point, b: Point): Point => [
    a[0] - b[0],
    a[1] - b[1],
    a[2] - b[2],
];

export const scale = (a: Point, k: number): Point => [
    a[0] * k,
    a[1] * k,
    a[2] * k,
];

export const dot = (a: Point, b: Point): number =>
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const unit = (a: Point): Point => scale(a, 1 / Math.hypot(...a));

export const lerp = (a: number, b: number, t: number): number =>
    a + (b - a) * t;

export const mix = (a: Point, b: Point, t: number): Point => [
    lerp(a[0], b[0], t),
    lerp(a[1], b[1], t),
    lerp(a[2], b[2], t),
];

export const clamp = (value: number, low: number, high: number): number =>
    Math.min(high, Math.max(low, value));

export const between = (value: number, low: number, high: number): boolean =>
    value > low && value < high;

// From `from`, every `step`, short of `to`.
export function* steps(
    from: number,
    to: number,
    step: number,
): Generator<number> {
    for (let at = from; at < to; at += step) {
        yield at;
    }
}

// The path that comes back to where it starts.
export const closed = <T>(points: readonly T[]): T[] => [
    ...points,
    ...points.slice(0, 1),
];

// Each point of a path with the one before it.
export const segments = <T>(points: readonly T[]): [T, T][] =>
    points.slice(1).map((point, i) => [points[i] as T, point]);
