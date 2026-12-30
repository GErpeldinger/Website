import { describe, expect, it } from 'vitest';
import { project } from '../../../../assets/game/projection/project';
import type {
    Scene,
    SceneObject,
    Shape,
} from '../../../../assets/game/projection/scene';
import { dotsOf, hullOf, linesOf, printOf } from './picture';

const scene = (...objects: SceneObject[]): Scene => ({
    camera: { eye: [2, 1, -10], yaw: 0.1, focus: 10 },
    floor: -0.5,
    road: 6,
    colors: {
        blue: { light: '#0000ff', strength: 0 },
        red: { light: '#ff0000', strength: 1 },
    },
    objects,
});

const object = (
    shape: Shape,
    more: Partial<SceneObject> = {},
): SceneObject => ({
    name: 'thing',
    color: 'blue',
    shapes: [shape],
    ...more,
});

const wide = { density: 0.1, narrow: false };
const line: Shape = {
    kind: 'line',
    role: 'edge',
    points: [
        [1, 2, 3],
        [4, 5, 6],
    ],
};
const triangle: Shape = {
    kind: 'face',
    material: 'none',
    corners: [
        [1, 0, 0],
        [2, 0, 0],
        [2, 1, 0],
    ],
};

describe('project', () => {
    it('draws in the color of the shape, or else of its object', () => {
        const { shapes } = object(line);
        const picture = project(
            scene(
                object(line, {
                    shapes: [...shapes, { ...line, color: 'red' }],
                }),
            ),
            wide,
        );
        expect(linesOf(picture).map(({ ink }) => ink)).toEqual([
            [0x0000ff, 0],
            [0xff0000, 1],
        ]);
    });

    it('puts an object in its place, with its mirror image', () => {
        const at = [10, 20, 30] as const;
        const lines = linesOf(
            project(scene(object({ ...line, mirror: true }, { at })), wide),
        );
        expect(lines).toMatchObject([
            { from: [11, 22, 33], to: [14, 25, 36] },
            { from: [9, 22, 33], to: [6, 25, 36] },
        ]);
        const hull = hullOf(
            project(scene(object({ ...triangle, mirror: true }, { at })), wide),
        );
        expect(hull.map((corner) => corner.at[0])).toEqual([
            11, 12, 12, 9, 8, 8,
        ]);
        expect(hullOf(project(scene(object(triangle)), wide))).toHaveLength(3);
    });

    it('slides an object in a narrow frame only', () => {
        const thing = object(line, { narrow: 0.5 });
        const from = (narrow: boolean): unknown =>
            linesOf(project(scene(thing), { density: 1, narrow }))[0]?.from;
        expect(from(false)).toEqual([1, 2, 3]);
        expect(from(true)).toEqual([1.5, 2, 3]);
        expect(
            linesOf(
                project(scene(object(line)), { density: 1, narrow: true }),
            )[0]?.from,
        ).toEqual([1, 2, 3]);
    });

    it('draws an object the same whatever is around it', () => {
        const pine = object({ kind: 'pine', places: [[0, 20, 5]], light: 1 });
        const alone = dotsOf(project(scene(pine), wide));
        const after = dotsOf(
            project(
                scene(
                    object(
                        { kind: 'pine', places: [[9, 20, 5]], light: 1 },
                        { name: 'other' },
                    ),
                    pine,
                ),
                wide,
            ),
        );
        expect(after.slice(-alone.length)).toEqual(alone);
    });

    // Every kind reaches its own drawing, whose test is in shapes/, once for each place.
    it.each<[string, Shape]>([
        [
            'opening',
            {
                kind: 'opening',
                frame: [0, 0, 1, 2],
                z: 0,
                panes: 1,
                material: 'door',
                pane: 'red',
            },
        ],
        [
            'box',
            {
                kind: 'box',
                corners: [0, 0, 0, 1, 1, 1],
                role: 'edge',
                material: 'none',
            },
        ],
        [
            'rake',
            {
                kind: 'rake',
                from: [0, 2, 0],
                to: [2, 3, 0],
                count: 2,
                height: 0.05,
            },
        ],
        [
            'ring',
            { kind: 'ring', center: [1, 1, 0], radius: 0.5, role: 'edge' },
        ],
        [
            'pipe',
            {
                kind: 'pipe',
                points: [
                    [0, 0, 0],
                    [0, 2, 0],
                ],
                radius: 0.1,
            },
        ],
        ['pole', { kind: 'pole', foot: [0, 0, 0], height: 2, radius: 0.1 }],
        [
            'wire',
            {
                kind: 'wire',
                role: 'edge',
                from: [0, 2, 0],
                to: [4, 2, 0],
                sag: 0.3,
            },
        ],
        ['grille', { kind: 'grille', rows: [[0, 0.3]], z: 0.5 }],
        ['text', { kind: 'text', text: '6', at: [0, 0, 0], height: 1 }],
        ['sign', { kind: 'sign', text: '6', box: [0, 0, 1, 1], z: 0.5 }],
        [
            'pine',
            {
                kind: 'pine',
                places: [
                    [0, 20, 2],
                    [1, 20, 2],
                ],
                light: 1,
            },
        ],
        [
            'poplar',
            {
                kind: 'poplar',
                places: [
                    [0, 20, 2],
                    [1, 20, 2],
                ],
                light: 1,
            },
        ],
        [
            'bare',
            {
                kind: 'bare',
                places: [
                    [0, 20, 2],
                    [1, 20, 2],
                ],
                light: 1,
            },
        ],
        [
            'ivy',
            {
                kind: 'ivy',
                places: [
                    { foot: [0, 5], stems: [[1, 3]] },
                    { foot: [3, 5], stems: [[1, 3]] },
                ],
                leaf: 'red',
                light: 1,
            },
        ],
        [
            'hedge',
            { kind: 'hedge', from: [0, 1], to: [3, 1], height: 1, light: 1 },
        ],
        [
            'ground',
            {
                kind: 'ground',
                sides: [
                    [
                        [0, 0],
                        [0, -4],
                    ],
                    [
                        [2, 0],
                        [2, -4],
                    ],
                ],
                drive: 'red',
            },
        ],
    ])('draws a %s', (_kind, shape) => {
        const drawn = project(scene(object(shape, { at: [1, 2, 3] })), wide);
        expect(printOf(drawn)).toMatchSnapshot();
    });
});
