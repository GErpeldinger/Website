import { outlinesOf, type Seen } from './outline';
import type { Scene, SceneObject } from './scene';
import {
    between,
    deepOf,
    floorIn,
    seenAt,
    thingIn,
    type Deep,
    type Eye,
    type Thing,
} from './sight';
import type { Point } from './vector';
import type { View } from './view';

// A box by the road, as it is seen to stand on the floor: its body, then its lid, each by its edges that go back
// from the road.
export type RoadBox = [front: Deep, back: Deep][][];

// The boxes that the page places (meters.ts). They are drawn a little nearer than the floor under their foot: seen
// the same from farther and bigger, they stand on it.
export const roadBoxesIn = (
    meters: readonly SceneObject[],
    scene: Scene,
    view: View,
): RoadBox[] => {
    const { center, horizon, focal } = view;
    const deep = (point: Point): Deep => deepOf(point, scene, view);
    return meters.map(({ shapes }) => {
        const solids = shapes
            .flatMap((shape) => (shape.kind === 'box' ? [shape.corners] : []))
            .map(([left, low, front, right, high, back]) =>
                [left, right].flatMap((x) =>
                    [low, high].map((y): [Deep, Deep] => [
                        deep([x, y, front]),
                        deep([x, y, back]),
                    ]),
                ),
            );
        const foot = Math.max(...solids.flat(2).map(({ y }) => y));
        const far = (floorIn(scene, view) - horizon) / (foot - horizon);
        const standing = ({ x, y, z }: Deep): Deep => ({
            x: center + (x - center) * far,
            y: horizon + (y - horizon) * far,
            z: (z + focal) * far - focal,
        });
        return solids.map((edges) =>
            edges.map(([front, back]) => [standing(front), standing(back)]),
        );
    });
};

// What the boxes are to someone who walks there: what they take of the floor.
export const thingsBy = (boxes: readonly RoadBox[], view: View): Thing[] =>
    boxes.flatMap((box) => thingIn(box.flat(2), Infinity, view));

// The outlines, on the page, of what the boxes hide of someone `z` behind the road: of a box that he is beside,
// what is nearer than him.
export const hiddenAt = (
    boxes: readonly RoadBox[],
    z: number,
    eye: Eye,
): Seen[][] =>
    outlinesOf(
        boxes.flat().map((edges) =>
            edges
                .filter(([front]) => front.z < z)
                .flatMap(([front, back]) => [
                    front,
                    between(
                        front,
                        back,
                        Math.min(1, (z - front.z) / (back.z - front.z)),
                    ),
                ])
                .map((at) => seenAt(at, eye)),
        ),
    );
