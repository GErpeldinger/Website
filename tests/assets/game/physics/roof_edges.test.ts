import { describe, expect, it } from 'vitest';
import type { Edge } from '../../../../assets/game/physics/edges';
import { roofEdges } from '../../../../assets/game/physics/roof_edges';
import type { Roof } from '../../../../assets/game/ports/scenery';
import { BY_CART, BY_PIPE, EYE, FURTHER, ROOFS, byCart, byPipe } from './roofs';

type Zones = Parameters<typeof roofEdges>[1];

const edgeOf = (roof: Roof, zones: Zones = []): Edge => {
    const [edge] = roofEdges({ eye: EYE, all: [roof] }, zones);
    if (!edge) {
        throw new Error('It is no edge.');
    }
    return edge;
};
const restsOn = (roof: Roof, zones?: Zones): unknown =>
    edgeOf(roof, zones).feet?.rests;

// A roof as high as `y`, at the page's own size.
const flat = (y: number, from = 300, to = 500): Roof => ({
    ...byCart,
    line: [
        { x: from, y, z: 0 },
        { x: to, y, z: 0 },
    ],
});

describe('the roofs as edges', () => {
    it('are none without a picture', () => {
        expect(roofEdges(undefined, [])).toEqual([]);
    });

    it('are one for each way, in the pixels of the road, for his feet only', () => {
        const edges = roofEdges(ROOFS, []);
        expect(edges.map(({ roof }) => roof?.id)).toEqual([
            BY_PIPE,
            BY_CART,
            FURTHER,
        ]);
        const [edge] = edges;
        expect(edge?.hands).toBeUndefined();
        expect(edge?.feet).toMatchObject({ from: 224, to: 576 });
        expect(edge?.feet?.at(400)).toBe(400);
        expect(edge?.roof?.roof).toBe(byPipe);
        expect(edge?.roof?.eye).toBe(EYE);
        expect(edge?.roof?.way.top).toBe(3);
    });

    it('have the same places to rest for the same roof, whatever the way', () => {
        const other = { ...byPipe, by: 'barn 2' };
        const [one, two] = roofEdges({ eye: EYE, all: [byPipe, other] }, []);
        expect(two?.feet?.rests).toBe(one?.feet?.rests);
    });
});

describe('where he rests on a roof', () => {
    it('is all along a flat one', () => {
        expect(restsOn(flat(300))).toEqual([{ from: 324, to: 474 }]);
    });

    const steep: Roof = {
        ...byCart,
        line: [
            { x: 300, y: 400, z: 0 },
            { x: 400, y: 300, z: 0 },
            { x: 500, y: 400, z: 0 },
        ],
    };

    it('is all along one that is no more than 6 px higher at one side of him', () => {
        const step = (high: number): Roof => ({
            ...byCart,
            line: [
                { x: 300, y: 300, z: 0 },
                { x: 395, y: 300, z: 0 },
                { x: 396, y: 300 + high, z: 0 },
                { x: 500, y: 300 + high, z: 0 },
            ],
        });
        expect(restsOn(step(6))).toEqual([{ from: 324, to: 474 }]);
        expect(restsOn(step(7))).toHaveLength(2);
    });

    it('is its ridge, where he sits level', () => {
        expect(restsOn(steep)).toEqual([{ from: 402, to: 402 }]);
    });

    it('is its slopes when a text covers the ridge', () => {
        const over = [{ min: { x: 390, y: 240 }, max: { x: 410, y: 260 } }];
        expect(restsOn(steep, over)).toEqual([
            { from: 324, to: 366 },
            { from: 432, to: 474 },
        ]);
    });

    // He is 70 px high there, and 40 wide, and stays 2 off what he could cover.
    it.each([
        ['beside its left', 478, 520, 280, [{ from: 324, to: 456 }]],
        [
            'touching him from its right',
            260,
            308,
            280,
            [{ from: 330, to: 474 }],
        ],
        ['over his head', 380, 420, 228, [{ from: 324, to: 474 }]],
        [
            'at his head',
            380,
            420,
            229,
            [
                { from: 324, to: 354 },
                { from: 444, to: 474 },
            ],
        ],
    ])('is clear of a text %s', (_where, left, right, bottom, rests) => {
        const text = {
            min: { x: left, y: bottom - 20 },
            max: { x: right, y: bottom },
        };
        expect(restsOn(flat(300), [text])).toEqual(rests);
    });

    it('may be over a text that starts at his soles', () => {
        const under = (y: number): Zones => [
            { min: { x: 300, y }, max: { x: 500, y: 400 } },
        ];
        expect(restsOn(flat(300), under(300))).toHaveLength(1);
        expect(restsOn(flat(300), under(299))).toHaveLength(0);
    });

    it('has all of him in the page', () => {
        expect(restsOn(flat(72))).toHaveLength(1);
        expect(restsOn(flat(71))).toEqual([]);
        // 24 px in from its end, and half of him.
        expect(restsOn(flat(300, -50, 60))).toEqual([{ from: 22, to: 34 }]);
    });

    it('is as he is seen there, half as big 1000 px behind the page', () => {
        const away = {
            ...flat(300),
            line: flat(300).line.map((at) => ({ ...at, z: 1000 })),
        };
        // His soles are at 350 on the page, and the top of his head at 315.
        const over = (bottom: number): Zones => [
            { min: { x: 442, y: 200 }, max: { x: 458, y: bottom } },
        ];
        expect(restsOn(away, over(313))).toEqual([{ from: 324, to: 474 }]);
        // 10 px on each side of him, and 2 more.
        expect(restsOn(away, over(314))).toEqual([
            { from: 324, to: 360 },
            { from: 444, to: 474 },
        ]);
    });
});
