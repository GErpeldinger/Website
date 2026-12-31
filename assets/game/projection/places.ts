import { nearestDoor, routeTo } from './routes';
import type { Pair, Rest, Scene } from './scene';
import {
    apart,
    between,
    deepOf,
    isHiddenBy,
    seenAt,
    sizeAt,
    type Climber,
    type Deep,
    type Thing,
} from './sight';
import { add, clamp, lerp, segments, type Point } from './vector';
import { TALL } from './stature';
import type { View } from './view';

// A point of the scene on the page, the size there of who is his own size on the road, and how far behind it that is.
interface Spot {
    x: number;
    y: number;
    size: number;
    z: number;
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

// The way as the scene has it, or from beside the boxes by the road when they stand on it.
const around = (
    [start, first, ...others]: readonly [Deep, Deep, ...Deep[]],
    boxes: readonly Thing[],
    view: View,
    climber: Climber,
): [Deep, ...Deep[]] | undefined => {
    const route = routeTo(first, { things: [], boxes }, view, climber);
    return (
        route && [
            { ...start, x: nearestDoor(route.from, start.x) },
            ...route.path,
            ...others,
        ]
    );
};

// Someone that big on the road, in pixels, is as tall as he is in the scene once he is there: where the page
// has him bigger, the perspective's size turns into that one on his way.
// Each step on the way is as long in the scene, so it is shorter on the page the farther it is.
// None where a box by the road stands before it.
export const placeIn = (
    scene: Scene,
    view: View,
    name: string,
    climber: Climber,
    boxes: readonly Thing[] = [],
): Place | undefined => {
    const object = scene.objects.find((each) => each.name === name);
    if (!object?.rest) {
        return undefined;
    }
    const { at = [0, 0, 0], narrow = 0, rest } = object;
    const aside: Point = [view.narrow ? narrow : 0, 0, 0];
    const fit = (TALL * view.focal) / scene.road / climber.high;
    const deep = (point: Point): Deep => deepOf(add(point, aside), scene, view);
    const spotOf = (point: Deep, part: number): Spot => ({
        ...seenAt(point, view),
        size: sizeAt(point, view) * lerp(1, fit, part),
        z: point.z,
    });
    const onFloor = ([x, z]: Pair): Deep => deep([x, scene.floor, z]);
    const [start, first, ...others] = rest.way;
    const way = around(
        [onFloor(start), onFloor(first), ...others.map(onFloor)],
        boxes,
        view,
        climber,
    );
    const seat = spotOf(deep(add(at, rest.spot)), 1);
    if (!way || boxes.some((box) => isHiddenBy(box, seat, climber))) {
        return undefined;
    }
    let length = 0;
    const legs = segments(way).map(([from, to]) => {
        const leg = { to, before: length, long: apart(from, to) };
        length += leg.long;
        return leg;
    });
    return {
        length,
        // All of the legs behind him, and a part of the one he is on.
        at: (part): Spot =>
            spotOf(
                legs.reduce(
                    (point, { to, before, long }) =>
                        between(
                            point,
                            to,
                            clamp((part * length - before) / long, 0, 1),
                        ),
                    way[0],
                ),
                part,
            ),
        rest: seat,
        pose: rest.pose,
    };
};
