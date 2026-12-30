import { land } from './land';
import type { Pair, Rest, Scene } from './scene';
import {
    add,
    clamp,
    lerp,
    scale,
    segments,
    subtract,
    type Point,
} from './vector';
import { TALL } from './stature';
import type { View } from './view';

// A point of the scene on the page, and the size there of who is his own size on the road.
interface Spot {
    x: number;
    y: number;
    size: number;
}

// A place of the scene where someone can go, seen on the page.
export interface Place {
    // How long the way there is, in the pixels of the road, where it starts.
    length: number;
    // From 0 on the road to 1, at the end of the way.
    at: (part: number) => Spot;
    rest: Spot;
    pose: Rest['pose'];
}

export const placesOf = ({ objects }: Scene): string[] =>
    objects.filter(({ rest }) => rest).map(({ name }) => name);

// Someone that high on the road, in pixels, is as tall as he is in the scene once he is there: where the page
// has him bigger, the perspective's size turns into that one on his way.
// Each step on the way is as long in the scene, so it is shorter on the page the farther it is.
export const placeIn = (
    scene: Scene,
    view: View,
    name: string,
    height: number,
): Place | undefined => {
    const object = scene.objects.find((each) => each.name === name);
    if (!object?.rest) {
        return undefined;
    }
    const { at = [0, 0, 0], narrow = 0, rest } = object;
    const aside: Point = [view.narrow ? narrow : 0, 0, 0];
    const fit = (TALL * view.focal) / scene.road / height;
    const spotOf = (point: Point, part: number): Spot => {
        const { x, y, depth } = land(add(point, aside), scene.camera, view);
        return { x, y, size: (scene.road / depth) * lerp(1, fit, part) };
    };
    const onFloor = ([x, z]: Pair): Point => [x, scene.floor, z];
    let length = 0;
    const legs = segments(rest.way.map(onFloor)).map(([from, to]) => {
        const go = subtract(to, from);
        const leg = { go, start: length, long: Math.hypot(...go) };
        length += leg.long;
        return leg;
    });
    return {
        length: (length * view.focal) / scene.road,
        // All of the legs behind him, and a part of the one he is on.
        at: (part): Spot =>
            spotOf(
                legs.reduce(
                    (point, { go, start, long }) =>
                        add(
                            point,
                            scale(
                                go,
                                clamp((part * length - start) / long, 0, 1),
                            ),
                        ),
                    onFloor(rest.way[0]),
                ),
                part,
            ),
        rest: spotOf(add(at, rest.spot), 1),
        pose: rest.pose,
    };
};
