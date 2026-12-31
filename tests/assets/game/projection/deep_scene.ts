import type {
    Scene,
    SceneObject,
    Shape,
} from '../../../../assets/game/projection/scene';
import {
    thingIn,
    type Deep,
    type Thing,
} from '../../../../assets/game/projection/sight';
import { viewOf, type View } from '../../../../assets/game/projection/view';

// A scene made up for the tests: the eye is 3 m up, straight ahead, and the road 5 m from it. A metre is 100 px
// of the road: a point at (x, y, z) is at 500 + 100 x, 700 - 100 y, and 100 (z - 5) px behind it.
export const sceneWith = (...objects: SceneObject[]): Scene => ({
    camera: { eye: [0, 3, 0], yaw: 0, focus: 10 },
    floor: 0,
    road: 5,
    colors: {},
    objects,
});

export const VIEW: View = {
    ...viewOf({ width: 1000, height: 800, ground: 700 }, sceneWith()),
    center: 500,
    horizon: 400,
    focal: 500,
    narrow: false,
};

export const thing = (
    name: string,
    over: Partial<SceneObject> = {},
): SceneObject => ({ name, color: 'blue', shapes: [], ...over });

// From a corner to the one across.
export const box = (
    ...corners: Extract<Shape, { kind: 'box' }>['corners']
): Shape => ({ kind: 'box', corners, role: 'edge', material: 'none' });

// Its ridge from a point to another, and what it stands on.
export const barn = (over: Partial<SceneObject> = {}): SceneObject =>
    thing('barn', {
        shapes: [
            {
                kind: 'rake',
                from: [1, 1.8, 10],
                to: [4, 1.8, 10],
                count: 9,
                height: 0.2,
            },
            {
                kind: 'pipe',
                points: [
                    [1.2, 1.9, 9.9],
                    [1.2, 1.7, 9.8],
                    [1.2, 0, 9.8],
                ],
                radius: 0.05,
            },
        ],
        ...over,
    });

export const deep = (x: number, y: number, z: number): Deep => ({ x, y, z });

// What stands on the road from there to there, as wide as told, and so high.
export const post = (
    [left, right]: [number, number],
    [near, far]: [number, number],
    high = 100,
): Thing[] =>
    thingIn(
        [
            deep(left, 700, near),
            deep(right, 700, near),
            deep(left, 700 - high, far),
            deep(right, 700 - high, far),
        ],
        9999,
        VIEW,
    );
