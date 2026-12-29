import { describe, expect, it } from 'vitest';
import {
    between,
    doorsTo,
    isInSight,
    pointsOf,
    sizeAt,
    thingIn,
    thingsOf,
    type Deep,
    type Thing,
} from '../../../../assets/game/projection/sight';
import { VIEW } from './deep_scene';

const deep = (x: number, y: number, z: number): Deep => ({ x, y, z });
const HIM = { wide: 40, high: 70 };

// What stands on the road from there to there, as wide as told, and so high.
const post = (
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

describe('the points of a shape', () => {
    it('are those of a line, a pipe and a face', () => {
        const points: [number, number, number][] = [
            [1, 2, 3],
            [4, 5, 6],
            [7, 8, 9],
        ];
        expect(pointsOf({ kind: 'line', points, role: 'edge' })).toEqual(
            points,
        );
        expect(pointsOf({ kind: 'pipe', points, radius: 1 })).toEqual(points);
        expect(
            pointsOf({
                kind: 'face',
                corners: points as never,
                material: 'none',
            }),
        ).toEqual(points);
    });

    it('are the eight corners of a box, and none for the rest', () => {
        const corners = pointsOf({
            kind: 'box',
            corners: [0, 1, 2, 3, 4, 5],
            role: 'edge',
            material: 'none',
        });
        expect(new Set(corners.map(String)).size).toBe(8);
        for (const [x, y, z] of corners) {
            expect([0, 3]).toContain(x);
            expect([1, 4]).toContain(y);
            expect([2, 5]).toContain(z);
        }
        expect(
            pointsOf({ kind: 'text', text: 'a', at: [0, 0, 0], height: 1 }),
        ).toEqual([]);
    });
});

describe('the things of an object', () => {
    const line = (x: number, y = 0, z = 0): Deep[] => [
        deep(x, y, z),
        deep(x + 10, y + 10, z + 10),
    ];

    it('are its shapes, those that touch together', () => {
        expect(thingsOf([line(0), line(14)])).toHaveLength(1);
        expect(thingsOf([line(0), line(15)])).toHaveLength(2);
        expect(thingsOf([line(14), line(0)])).toHaveLength(1);
        expect(thingsOf([line(15), line(0)])).toHaveLength(2);
        expect(thingsOf([line(0), line(0, 15)])).toHaveLength(2);
        expect(thingsOf([line(0), line(0, 0, 15)])).toHaveLength(2);
        expect(thingsOf([line(0), []])).toHaveLength(1);
    });

    it('are one when another shape joins two of them', () => {
        const [one, ...others] = thingsOf([
            line(0),
            line(24),
            line(12),
            line(90),
        ]);
        expect(others).toHaveLength(1);
        expect(one).toHaveLength(6);
        expect(others[0]).toHaveLength(2);
    });
});

describe('what is in front of a place', () => {
    it('hides what it covers on the page, and takes the floor under it', () => {
        const [thing] = post([600, 700], [500, 500]);
        expect(thing).toEqual({
            near: 500,
            // Half as far from the point straight ahead.
            hides: { left: 550, right: 600, top: 500, bottom: 550 },
            takes: { left: 600, right: 700, top: 500, bottom: 500 },
        });
        expect(sizeAt(deep(0, 0, 500), VIEW)).toBe(0.5);
    });

    it('is as near as its nearest point', () => {
        expect(post([600, 700], [100, 120])[0]?.near).toBe(100);
    });

    it('is only what is nearer than it, and not behind the eye', () => {
        const points = [
            deep(0, 700, -260),
            deep(10, 700, 100),
            deep(20, 600, 300),
        ];
        expect(thingIn(points, 300, VIEW)[0]?.takes).toMatchObject({
            left: 10,
            right: 10,
        });
        expect(thingIn(points, 301, VIEW)[0]?.takes).toMatchObject({
            right: 20,
        });
        expect(thingIn([deep(0, 700, -250)], 300, VIEW)).toEqual([]);
        expect(thingIn([deep(0, 700, -249)], 300, VIEW)).toHaveLength(1);
        expect(thingIn(points, 100, VIEW)).toEqual([]);
    });
});

describe('whether he is seen', () => {
    const at = deep(500, 700, 500);
    const seen = (things: Thing[], line = [at, at]): boolean =>
        isInSight(line, things, VIEW, HIM);

    it('is so with nothing in front', () => {
        expect(seen([])).toBe(true);
    });

    // At 500 px he is 20 px wide and 35 high on the page, from 490 to 510 and from 515 to 550.
    const cover = (
        left: number,
        right: number,
        top: number,
        bottom: number,
        near = 0,
    ): Thing => ({
        near,
        hides: { left, right, top, bottom },
        takes: { left: 0, right: 0, top: 0, bottom: 0 },
    });

    it('is so until more than a third of him is hidden', () => {
        expect(seen([cover(490, 496.6, 0, 999)])).toBe(true);
        expect(seen([cover(490, 496.7, 0, 999)])).toBe(false);
        expect(seen([cover(503.4, 999, 0, 999)])).toBe(true);
        expect(seen([cover(503.3, 999, 0, 999)])).toBe(false);
        expect(seen([cover(0, 999, 538.4, 999)])).toBe(true);
        expect(seen([cover(0, 999, 538.3, 999)])).toBe(false);
        expect(seen([cover(0, 999, 0, 526.6)])).toBe(true);
        expect(seen([cover(0, 999, 0, 526.7)])).toBe(false);
        expect(seen([cover(600, 700, 0, 999)])).toBe(true);
        expect(seen([cover(300, 400, 0, 100)])).toBe(true);
    });

    it('is so with just a third of him hidden', () => {
        const wide = { wide: 60, high: 70 };
        const sees = (right: number): boolean =>
            isInSight([at, at], [cover(485, right, 0, 999)], VIEW, wide);
        expect(sees(495)).toBe(true);
        expect(sees(495.1)).toBe(false);
    });

    it('is so in front of a thing', () => {
        expect(seen([cover(0, 999, 0, 999, 500)])).toBe(true);
        expect(seen([cover(0, 999, 0, 999, 499)])).toBe(false);
    });

    it('has to be all along the way, between its points too', () => {
        const line = [deep(300, 700, 500), deep(700, 700, 500)];
        expect(seen([cover(496, 504, 0, 999)], line)).toBe(false);
        expect(seen([cover(640, 700, 0, 999)], line)).toBe(true);
    });

    it('has all of him in the page', () => {
        expect(seen([], [at, deep(20, 700, 0)])).toBe(true);
        expect(seen([], [at, deep(19, 700, 0)])).toBe(false);
        expect(seen([], [at, deep(980, 700, 0)])).toBe(true);
        expect(seen([], [at, deep(981, 700, 0)])).toBe(false);
    });
});

describe('where he can leave the road', () => {
    const foot = deep(500, 700, 400);
    const doors = (...things: Thing[]): { from: number; to: number }[] =>
        doorsTo(foot, things, VIEW, HIM);

    it('is everywhere with nothing on the floor', () => {
        expect(doors()).toEqual([{ from: 20, to: 980 }]);
    });

    it('is on both sides of what stands in his way', () => {
        // Low, so that it hides nothing.
        const [left, right, ...others] = doors(
            ...post([480, 520], [100, 120], 2),
        );
        expect(others).toEqual([]);
        expect(left?.from).toBe(20);
        expect(right?.to).toBe(980);
        // A quarter of the way there, he passes 20 px beside it.
        expect(left?.to).toBeLessThan(500 - 40);
        expect(left?.to).toBeGreaterThan(500 - 75);
        expect(right?.from).toBeGreaterThan(500 + 40);
    });

    it('is everywhere when it is 20 px off his way, on any side', () => {
        const isOpen = (...thing: Parameters<typeof post>): boolean =>
            doors(...post(...thing)).some(
                ({ from, to }) => from <= 500 && to >= 500,
            );
        const [near, far] = [
            [100, 120],
            [-30, -20],
        ] as [number, number][] as [[number, number], [number, number]];
        expect(isOpen([520, 560], near, 2)).toBe(true);
        expect(isOpen([519, 560], near, 2)).toBe(false);
        expect(isOpen([440, 480], near, 2)).toBe(true);
        expect(isOpen([440, 481], near, 2)).toBe(false);
        expect(isOpen([480, 520], far, 2)).toBe(true);
        expect(isOpen([480, 520], [-30, -19], 2)).toBe(false);
        expect(isOpen([480, 520], [420, 430], 2)).toBe(true);
        expect(isOpen([480, 520], [419, 430], 2)).toBe(false);
    });

    it('is none when that stands right before where he goes', () => {
        expect(doors(...post([480, 520], [385, 390], 2))).toEqual([]);
    });

    it('is not where something hides him on the way', () => {
        const hidden = doors(...post([100, 200], [10, 20], 300));
        expect(hidden.length).toBeGreaterThan(0);
        expect(hidden[0]?.from).toBeGreaterThan(200);
    });
});

it('goes from a point to another', () => {
    expect(between(deep(0, 10, 20), deep(10, 20, 40), 0.5)).toEqual(
        deep(5, 15, 30),
    );
});
