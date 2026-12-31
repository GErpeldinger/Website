import { describe, expect, it } from 'vitest';
import { atOnce } from '../../../../assets/game/projection/at_once';
import {
    roofsIn as findRoofs,
    type Jumper,
    type Roof,
} from '../../../../assets/game/projection/roofs';
import type {
    SceneObject,
    Shape,
} from '../../../../assets/game/projection/scene';
import type { Thing } from '../../../../assets/game/projection/sight';
import { barn, box, deep, post, sceneWith, thing, VIEW } from './deep_scene';

const HIM: Jumper = {
    wide: 40,
    high: 70,
    hop: 140,
    leap: { up: 140, across: 140, reach: 79 },
};
const roofsIn = (...of: Parameters<typeof findRoofs>): Roof[] =>
    atOnce(findRoofs(...of));
const roofs = (...objects: SceneObject[]): Roof[] =>
    roofsIn(sceneWith(...objects), VIEW, HIM);
const onlyRoof = (...objects: SceneObject[]): ReturnType<typeof roofs>[0] => {
    const [roof, ...others] = roofs(...objects);
    expect(others).toEqual([]);
    if (!roof) {
        throw new Error('He can’t get onto it.');
    }
    return roof;
};
const cartAt = (z: number, over: Partial<SceneObject> = {}): SceneObject =>
    thing('cart', {
        shapes: [box(2, 0, z - 0.5, 3, 0.9, z + 0.5)],
        holds: [
            [
                [2, 0.9, z],
                [3, 0.9, z],
            ],
        ],
        ...over,
    });
const rake = (
    from: [number, number, number],
    to: [number, number, number],
): SceneObject['shapes'][number] => ({
    kind: 'rake',
    from,
    to,
    count: 9,
    height: 0.2,
});
const pipeAt = (
    x: number,
    { foot = 0, bend = x, z = 9.8 } = {},
): Extract<Shape, { kind: 'pipe' }> => ({
    kind: 'pipe',
    points: [
        [x, 1.9, z + 0.1],
        [x, 1.7, z],
        [bend, foot, z],
    ],
    radius: 0.05,
});

describe('the roofs of a scene', () => {
    it('are none without a way up', () => {
        expect(roofs()).toEqual([]);
        expect(roofs(thing('tree'))).toEqual([]);
        const { shapes } = barn();
        expect(roofs(barn({ shapes: shapes.slice(0, 1) }))).toEqual([]);
    });

    it('are the top of the tiles, in the pixels of the road, by a pipe from the floor to its bend', () => {
        const { line, onto, by, foot, links, from } = onlyRoof(barn());
        const near = (x: number, y: number, z: number): object => ({
            x: expect.closeTo(x) as number,
            y: expect.closeTo(y) as number,
            z: expect.closeTo(z) as number,
        });
        expect(line).toEqual([near(600, 500, 500), near(900, 500, 500)]);
        expect(onto).toBe('barn 1');
        expect(by).toBe('barn 1');
        expect(foot).toEqual(near(620, 700, 480));
        expect(links).toEqual([
            {
                kind: 'pipe',
                pipe: [near(620, 700, 480), near(620, 530, 480)],
                line,
                to: near(624, 500, 500),
            },
        ]);
        expect(from).toEqual([{ from: 20, to: 980 }]);
    });

    it('are where the object is, and nearer on a narrow page', () => {
        const moved = barn({ at: [-1, 0, 0], narrow: -2 });
        expect(onlyRoof(moved).foot.x).toBeCloseTo(520);
        const [narrow] = roofsIn(
            sceneWith(moved),
            { ...VIEW, narrow: true },
            HIM,
        );
        expect(narrow?.foot.x).toBeCloseTo(320);
    });

    it('are one where two lines of tiles meet, from left to right', () => {
        const joined = barn({
            shapes: [
                rake([1, 1.8, 10], [2.5, 2, 10]),
                rake([4, 1.8, 10], [2.5, 2, 10]),
                pipeAt(1.2),
            ],
        });
        expect(onlyRoof(joined).line.map(({ x }) => Math.round(x))).toEqual([
            600, 750, 900,
        ]);
        const three = barn({
            shapes: [
                rake([1, 1.8, 10], [2, 1.8, 10]),
                rake([2, 1.8, 10], [3, 1.8, 10]),
                rake([3, 1.8, 10], [4, 1.8, 10]),
                pipeAt(1.2),
            ],
        });
        expect(onlyRoof(three).line).toHaveLength(4);
    });

    it('are two where they don’t', () => {
        const apart = barn({
            shapes: [
                rake([1, 1.8, 10], [2.5, 1.8, 10]),
                rake([2.6, 1.8, 10], [4, 1.8, 10]),
                pipeAt(1.2),
            ],
        });
        expect(roofs(apart).map(({ line }) => line.length)).toEqual([2, 2]);
    });

    it.each([
        ['upright', pipeAt(1.2), 1],
        ['nearly so', pipeAt(1.2, { bend: 1.24 }), 1],
        ['leaning', pipeAt(1.2, { bend: 1.26 }), 0],
        ['as much as that', pipeAt(0.05, { bend: 0 }), 1],
        ['just over the floor', pipeAt(1.2, { foot: 0.05 }), 1],
        ['higher', pipeAt(1.2, { foot: 0.06 }), 0],
    ])('are had by a pipe that is %s, or not', (_how, pipe, many) => {
        const shapes = [
            rake([pipe.points[0]?.[0] ?? 0, 1.8, 10], [4, 1.8, 10]),
            pipe,
        ];
        expect(roofs(barn({ shapes }))).toHaveLength(many);
    });

    it('are had by each pipe, by its own name', () => {
        const { shapes } = barn();
        const two = barn({ shapes: [...shapes, pipeAt(3.8)] });
        expect(roofs(two).map(({ by }) => by)).toEqual(['barn 1', 'barn 2']);
    });

    it('are had by what stands before them', () => {
        const { shapes } = barn();
        const { by, foot, links } = onlyRoof(
            barn({ shapes: shapes.slice(0, 1) }),
            cartAt(9),
        );
        expect(by).toBe('cart');
        // Half his width before the cart, which starts 350 px behind the road.
        expect(foot.z).toBeCloseTo(330);
        expect(foot.y).toBeCloseTo(700);
        expect(links.map(({ kind }) => kind)).toEqual(['hop', 'walk', 'leap']);
    });

    it('have to look big enough for him to be seen there', () => {
        // At 12.8 m, he is 0.39 of his size on the road.
        const far = (z: number): SceneObject =>
            barn({
                shapes: [
                    rake([1, 1.8, z], [4, 1.8, z]),
                    pipeAt(1.2, { z: z - 0.2 }),
                ],
            });
        expect(roofs(far(5 / 0.39))).toHaveLength(1);
        expect(roofs(far(12.9))).toEqual([]);
        expect(roofs(far(5))).toEqual([]);
        const leaning = barn({
            shapes: [rake([1, 1.8, 10], [6, 1.8, 13]), pipeAt(1.2)],
        });
        expect(roofs(leaning)).toEqual([]);
    });

    it('are lines across the page, not those that go away', () => {
        const away = (far: number): SceneObject =>
            barn({
                shapes: [
                    rake([0, 1.8, 7], [1, 1.8, far]),
                    pipeAt(0.1, { z: 6.9 }),
                ],
            });
        expect(roofs(away(7.5))).toHaveLength(1);
        expect(roofs(away(8))).toEqual([]);
        expect(roofs(away(9))).toEqual([]);
    });

    it('are over the floor, however high that is', () => {
        const down = [0, -1, 0] as const;
        const { shapes } = barn();
        const scene = sceneWith(
            barn({ at: [...down], shapes: shapes.slice(0, 1) }),
            cartAt(9, { at: [...down] }),
        );
        const { eye, ...camera } = scene.camera;
        const [roof] = roofsIn(
            {
                ...scene,
                floor: -1,
                camera: { ...camera, eye: [eye[0], eye[1] - 1, eye[2]] },
            },
            VIEW,
            HIM,
        );
        expect(roof?.foot.y).toBeCloseTo(700);
    });

    it('are none behind what hides him on his way up', () => {
        const wall = thing('wall', { shapes: [box(0, 0, 7, 2, 2.5, 7.1)] });
        expect(roofs(barn(), wall)).toEqual([]);
        const behind = thing('wall', {
            shapes: [box(0, 0, 11, 2, 2.5, 11.1)],
        });
        expect(roofs(barn(), behind)).toHaveLength(1);
        // Before the roof, and behind what he leaps from.
        const { shapes: tiles } = barn();
        const low = barn({ shapes: tiles.slice(0, 1) });
        const between = thing('wall', {
            shapes: [box(1, 0.95, 9.6, 4, 3, 9.7)],
        });
        expect(roofs(low, cartAt(9))).toHaveLength(1);
        expect(roofs(low, cartAt(9), between)).toEqual([]);
        // He is on it: it doesn’t hide him.
        const { shapes } = barn();
        const porch = barn({
            shapes: [...shapes, box(0, 0, 9, 2, 2.5, 9.1)],
        });
        expect(roofs(porch)).toHaveLength(1);
    });

    it('have him leave the road beside what stands on the floor', () => {
        const stone = thing('stone', {
            shapes: [box(1, 0, 6, 1.4, 0.02, 6.2)],
        });
        expect(onlyRoof(barn(), stone).from.length).toBeGreaterThan(1);
    });

    it('are none where he would leave the road nowhere', () => {
        const ditch = thing('ditch', {
            shapes: [box(-9, 0, 6, 9, 0.02, 6.2)],
        });
        expect(roofs(barn(), ditch)).toEqual([]);
    });

    it('are had round the boxes by the road, that may hide him', () => {
        const by = (...boxes: Thing[]): ReturnType<typeof roofs>[0][] =>
            roofsIn(sceneWith(barn()), VIEW, HIM, boxes);
        expect(by()[0]?.turns).toEqual([]);
        // Before the foot of the pipe, and high enough to hide him.
        const [roof, ...others] = by(...post([500, 760], [440, 460], 300));
        expect(others).toEqual([]);
        expect(roof?.turns).toEqual([deep(479, 700, 461)]);
        expect(roof?.foot.x).toBeCloseTo(620);
        expect(roof?.from.length).toBeGreaterThan(0);
        expect(by(...post([-9999, 9999], [440, 460]))).toEqual([]);
    });

    it('are not had by a way that is far longer than another', () => {
        const long = (z: number, both: boolean): SceneObject =>
            barn({
                shapes: [
                    rake([-4, 1.8, 7], [-3.4, 1.8, 7]),
                    pipeAt(-3.8, { z: 6.8 }),
                    rake([-3.1, 1.8, 7], [z, 1.8, 7]),
                    rake([z + 0.3, 1.8, 7], [z + 1, 1.8, 7]),
                    ...(both ? [pipeAt(z + 0.8, { z: 6.8 })] : []),
                ],
            });
        const byEach = (z: number, both = true): number[] => {
            const all = roofs(long(z, both));
            return [...new Set(all.map(({ line }) => line))].map(
                (line) => all.filter((roof) => roof.line === line).length,
            );
        };
        expect(byEach(0)).toEqual([2, 2, 2]);
        expect(byEach(3)).toEqual([1, 2, 1]);
        // The only one is never too long.
        expect(byEach(3, false)).toEqual([1, 1, 1]);
    });
});
