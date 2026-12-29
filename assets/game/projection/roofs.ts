import { land } from './land';
import { chainsTo, type Chain, type Edge, type Pipe } from './chains';
import type { Scene, SceneObject, Shape } from './scene';
import {
    doorsTo,
    isInSight,
    pointsOf,
    sizeAt,
    thingIn,
    thingsOf,
    type Climber,
    type Deep,
    type Eye,
    type Thing,
} from './sight';
import { add, type Point } from './vector';
import type { View } from './view';

// A roof he gets onto, and one way to do it.
interface Roof {
    // Its edge, from left to right.
    line: Deep[];
    // What it is, and what the way goes by: always the same names for the same ones, at every size.
    onto: string;
    by: string;
    // Where he can leave the road for it, straight ahead, and where that takes him.
    from: { from: number; to: number }[];
    foot: Deep;
    links: Chain['links'];
}

// What he can do, in pixels of the road: a hop, and the longest leap his hands end, from his feet.
export interface Jumper extends Climber {
    hop: number;
    leap: { up: number; across: number; reach: number };
}

// Someone smaller than this there, from 1 on the road, is too far to be seen climbing.
const SMALLEST = 0.39;
// A pipe is upright within this, in metres.
const UPRIGHT = 0.05;
// A way this much longer than the shortest one is left out.
const LONGEST = 2.4;

const deepOf = (point: Point, scene: Scene, view: Eye): Deep => {
    const { x, y, depth } = land(point, scene.camera, view);
    const size = scene.road / depth;
    return {
        x: view.center + (x - view.center) / size,
        y: view.horizon + (y - view.horizon) / size,
        z: ((depth - scene.road) * view.focal) / scene.road,
    };
};

const placed = (
    { at = [0, 0, 0], narrow = 0 }: SceneObject,
    points: readonly Point[],
    view: View,
): Point[] => {
    const to = add(at, [view.narrow ? narrow : 0, 0, 0]);
    return points.map((point) => add(point, to));
};

// The tops of the tiles, those of a line joined where they meet.
const tilesOf = ({ shapes }: SceneObject): Point[][] => {
    const lines: Point[][] = [];
    for (const shape of shapes) {
        if (shape.kind !== 'rake') {
            continue;
        }
        const up: Point = [0, shape.height, 0];
        const ends = [add(shape.from, up), add(shape.to, up)].sort(
            (a, b) => a[0] - b[0],
        );
        const line = lines.find(
            (each) => String(each.at(-1)) === String(ends[0]),
        );
        if (line) {
            line.push(...ends.slice(1));
        } else {
            lines.push(ends);
        }
    }
    return lines;
};

// From the floor to the bend under the eave: what is behind the tiles is left out.
const standing = (shape: Shape, floor: number): Point[] => {
    const points = shape.kind === 'pipe' ? shape.points.toReversed() : [];
    const [foot, next] = points;
    return foot &&
        next &&
        foot[1] <= floor + UPRIGHT &&
        Math.abs(foot[0] - next[0]) <= UPRIGHT
        ? points.slice(0, -1)
        : [];
};

// The edges he can stand on, big enough to be seen there, and the pipes from the floor.
const holdsOf = (
    object: SceneObject,
    { floor }: Scene,
    deep: (object: SceneObject, points: readonly Point[]) => Deep[],
): { edges: Edge[]; pipes: Pipe[] } => {
    const tiles = tilesOf(object);
    return {
        edges: [...tiles, ...(object.holds ?? [])].map((line, index) => {
            const points = deep(object, line);
            const [first, last] = [points[0], points.at(-1)] as [Deep, Deep];
            return {
                object,
                name: `${object.name} ${String(index + 1)}`,
                line: points,
                isHouse: tiles.length > 0,
                isAcross: last.x - first.x > Math.abs(last.z - first.z),
            };
        }),
        pipes: object.shapes
            .map((shape) => standing(shape, floor))
            .filter((points) => points.length > 0)
            .map((points, index) => ({
                object,
                name: `${object.name} ${String(index + 1)}`,
                points: deep(object, points),
            })),
    };
};

// Where someone of this size can go up onto the roofs of a scene, as it lands on the page: by the pipes, and by
// what he can hop on, where nothing in front hides him.
export const roofsIn = (scene: Scene, view: View, climber: Jumper): Roof[] => {
    const deep = (object: SceneObject, points: readonly Point[]): Deep[] =>
        placed(object, points, view).map((point) => deepOf(point, scene, view));
    const all = scene.objects.map((object) => ({
        object,
        things: thingsOf(
            object.shapes.map((shape) => deep(object, pointsOf(shape))),
        ),
    }));
    const front = (far: number, but: readonly SceneObject[]): Thing[] =>
        all
            .filter(({ object }) => !but.includes(object))
            .flatMap(({ things }) => things)
            .flatMap((points) => thingIn(points, far, view));
    const isShown = ({ object, points }: Chain['seen'][number]): boolean =>
        isInSight(
            points,
            front(Math.max(...points.map(({ z }) => z)), object),
            view,
            climber,
        );
    const holds = scene.objects.map((object) => holdsOf(object, scene, deep));
    const edges = holds
        .flatMap((each) => each.edges)
        .filter(({ line }) =>
            line.every((at) => at.z > 0 && sizeAt(at, view) >= SMALLEST),
        );
    const metre = view.focal / scene.road;
    const chains = chainsTo(
        edges,
        holds.flatMap(({ pipes }) => pipes),
        climber,
        {
            metre,
            floor: view.horizon + (scene.camera.eye[1] - scene.floor) * metre,
            nearest: ({ name }) =>
                Math.min(
                    ...(all
                        .find(({ object }) => object.name === name)
                        ?.things.flat()
                        .map(({ z }) => z) ?? []),
                ),
        },
    );
    const roofs = chains.flatMap(
        ({ line, onto, by, links, foot, seen, long }) => {
            const but = seen[0]?.object ?? [];
            const from = doorsTo(foot, front(foot.z, but), view, climber);
            return from.length > 0 && seen.every(isShown)
                ? [{ roof: { line, onto, by, from, foot, links }, long }]
                : [];
        },
    );
    return roofs
        .filter(({ roof, long }) =>
            roofs.every(
                (other) =>
                    other.roof.line !== roof.line ||
                    // Stryker disable next-line EqualityOperator: no two ways are exactly this far apart
                    long <= other.long * LONGEST,
            ),
        )
        .map(({ roof }) => roof);
};
