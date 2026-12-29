import type { Shape } from './scene';
import { segments, type Point } from './vector';
import type { View } from './view';

// A point in the pixels of the road: `x` and `y` as on the page, and how far it is behind the page.
export interface Deep {
    x: number;
    y: number;
    z: number;
}

interface Rectangle {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

// The eye's own point of the page, and how far it is from the road.
export type Eye = Pick<View, 'center' | 'focal' | 'horizon'>;

// How big who climbs there is on the road, in pixels.
export interface Climber {
    wide: number;
    high: number;
}

export interface Thing {
    // What it hides on the page, and the floor it takes: `top` and `bottom` are how far it goes behind the road.
    hides: Rectangle;
    takes: Rectangle;
    near: number;
}

// No more than this part of him is hidden.
const HIDDEN = 1 / 3;
// He looks for room this often, in px.
const EVERY = 10;
// Two shapes this near are of one thing.
const TOGETHER = 4;

// How big what is there looks, from 1 on the road.
export const sizeAt = ({ z }: Deep, { focal }: Eye): number =>
    focal / (focal + z);

const seenAt = (at: Deep, eye: Eye): { x: number; y: number } => {
    const size = sizeAt(at, eye);
    return {
        x: eye.center + (at.x - eye.center) * size,
        y: eye.horizon + (at.y - eye.horizon) * size,
    };
};

export const pointsOf = (shape: Shape): Point[] => {
    switch (shape.kind) {
        case 'line':
        case 'pipe':
            return shape.points;
        case 'face':
            return [...shape.corners];
        case 'box': {
            const [a, b, c, d, e, f] = shape.corners;
            return [
                [a, b, c],
                [d, e, f],
                [a, b, f],
                [d, e, c],
                [a, e, c],
                [d, b, f],
                [a, e, f],
                [d, b, c],
            ];
        }
        default:
            return [];
    }
};

const boundsOf = (points: readonly { x: number; y: number }[]): Rectangle => ({
    left: Math.min(...points.map(({ x }) => x)),
    right: Math.max(...points.map(({ x }) => x)),
    top: Math.min(...points.map(({ y }) => y)),
    bottom: Math.max(...points.map(({ y }) => y)),
});

// How much of one is behind the other, from 0 to 1.
const covered = (one: Rectangle, other: Rectangle): number => {
    const across =
        Math.min(one.right, other.right) - Math.max(one.left, other.left);
    const down =
        Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top);
    return (
        (Math.max(0, across) * Math.max(0, down)) /
        ((one.right - one.left) * (one.bottom - one.top))
    );
};

const crosses = (
    { x, z }: Deep,
    { left, right, top, bottom }: Rectangle,
    half: number,
): boolean =>
    x > left - half && x < right + half && z > top - half && z < bottom + half;

const isTogether = (one: readonly Deep[], other: readonly Deep[]): boolean =>
    (['x', 'y', 'z'] as const).every((axis) => {
        const [here, there] = [one, other].map((points) =>
            points.map((point) => point[axis]),
        ) as [number[], number[]];
        return (
            Math.min(...here) <= Math.max(...there) + TOGETHER &&
            Math.min(...there) <= Math.max(...here) + TOGETHER
        );
    });

// The things an object is made of: its shapes, those that touch together. He may pass between two of them.
export const thingsOf = (shapes: readonly Deep[][]): Deep[][] =>
    shapes
        .filter((points) => points.length > 0)
        .reduce<Deep[][]>((things, points) => {
            const near = things.filter((thing) => isTogether(thing, points));
            return [
                ...things.filter((thing) => !near.includes(thing)),
                [...near.flat(), ...points],
            ];
        }, []);

// What is in front of something `far` behind the road.
export const thingIn = (
    all: readonly Deep[],
    far: number,
    view: View,
): Thing[] => {
    const points = all.filter(({ z }) => z < far && z > -view.focal / 2);
    return points.length > 0
        ? [
              {
                  near: Math.min(...points.map(({ z }) => z)),
                  hides: boundsOf(points.map((at) => seenAt(at, view))),
                  takes: boundsOf(points.map(({ x, z }) => ({ x, y: z }))),
              },
          ]
        : [];
};

// Someone standing there, as he is seen.
const himAt = (at: Deep, view: View, { wide, high }: Climber): Rectangle => {
    const { x, y } = seenAt(at, view);
    const size = sizeAt(at, view);
    return {
        left: x - (wide / 2) * size,
        right: x + (wide / 2) * size,
        top: y - high * size,
        bottom: y,
    };
};

// No more than a part of him is hidden there.
const isSeen = (
    at: Deep,
    things: readonly Thing[],
    view: View,
    climber: Climber,
): boolean => {
    const him = himAt(at, view, climber);
    return things.every(
        ({ hides, near }) => near >= at.z || covered(him, hides) <= HIDDEN,
    );
};

export const apart = (one: Deep, other: Deep): number =>
    Math.hypot(one.x - other.x, one.y - other.y, one.z - other.z);

export const between = (from: Deep, to: Deep, part: number): Deep => ({
    x: from.x + (to.x - from.x) * part,
    y: from.y + (to.y - from.y) * part,
    z: from.z + (to.z - from.z) * part,
});

// Points of a line, this often.
const along = (from: Deep, to: Deep): Deep[] => {
    // Stryker disable next-line ArithmeticOperator: a hundred times as many points, for the same answer
    const count = Math.max(1, Math.ceil(apart(from, to) / EVERY));
    return Array.from({ length: count + 1 }, (_, step) =>
        between(from, to, step / count),
    );
};

// All along that line, he is seen and in the page.
export const isInSight = (
    line: readonly Deep[],
    front: readonly Thing[],
    view: View,
    climber: Climber,
): boolean =>
    segments(line)
        .flatMap(([from, to]) => along(from, to))
        .every((at) => {
            const { left, right } = himAt(at, view, climber);
            return (
                left >= 0 &&
                right <= view.width &&
                isSeen(at, front, view, climber)
            );
        });

// Where on the road he can go straight to it from, past what is on the floor and not behind it.
export const doorsTo = (
    foot: Deep,
    things: readonly Thing[],
    view: View,
    climber: Climber,
): { from: number; to: number }[] => {
    const { wide } = climber;
    const doors: { from: number; to: number }[] = [];
    let open: { from: number; to: number } | undefined;
    for (let x = wide / 2; x <= view.width - wide / 2; x += EVERY) {
        const isClear = along({ x, y: foot.y, z: 0 }, foot).every(
            (at) =>
                things.every(({ takes }) => !crosses(at, takes, wide / 2)) &&
                isSeen(at, things, view, climber),
        );
        if (!isClear) {
            open = undefined;
        } else if (open) {
            open.to = x;
        } else {
            open = { from: x, to: x };
            doors.push(open);
        }
    }
    return doors;
};
