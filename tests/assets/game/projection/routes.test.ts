import { describe, expect, it } from 'vitest';
import {
    nearestDoor,
    routeTo,
    type Route,
} from '../../../../assets/game/projection/routes';
import {
    along,
    type Deep,
    type Thing,
} from '../../../../assets/game/projection/sight';
import { segments } from '../../../../assets/game/projection/vector';
import { deep, post, VIEW } from './deep_scene';

const HIM = { wide: 40, high: 70 };

describe('where he can leave the road', () => {
    const foot = deep(500, 700, 400);
    const doors = (...things: Thing[]): { from: number; to: number }[] =>
        routeTo(foot, { things, boxes: [] }, VIEW, HIM)?.from ?? [];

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

describe('the way round the boxes by the road', () => {
    const foot = deep(500, 700, 400);
    const to = (
        boxes: Thing[],
        things: Thing[] = [],
        end = foot,
    ): Route | undefined => routeTo(end, { things, boxes }, VIEW, HIM);
    // A row of them across the road, before where he goes.
    const row = post([400, 600], [350, 370]);
    // How near he comes to what is on the floor, aside, where he is beside it.
    const isClear = (path: readonly Deep[], thing: Thing): boolean => {
        const { left, right, top, bottom } = thing.takes;
        return segments(path)
            .flatMap(([one, other]) => along(one, other))
            .every(
                ({ x, z }) =>
                    z <= top ||
                    z >= bottom ||
                    x <= left - 20 ||
                    x >= right + 20,
            );
    };

    it('is straight ahead beside them, where it can be', () => {
        const route = to(post([480, 520], [100, 120]));
        expect(route?.path).toEqual([foot]);
        expect(route?.from).toHaveLength(2);
        // They may hide him, however high they are.
        expect(to(post([0, 200], [10, 20], 900))?.path).toEqual([foot]);
    });

    it('may go right behind one, but not through it', () => {
        expect(to(post([480, 520], [370, 398]))?.path).toHaveLength(2);
        expect(to(post([480, 520], [370, 401]))).toBeUndefined();
    });

    it('turns at their nearest corner, a little off', () => {
        const [aside] = post([300, 540], [350, 370]) as [Thing];
        const route = to([aside]);
        expect(route?.path).toEqual([deep(561, 700, 371), foot]);
        for (const { from, to: last } of route?.from ?? []) {
            for (const x of [from, last]) {
                const start = deep(x, 700, 0);
                const path = [start, ...(route?.path ?? [])];
                expect(isClear(path, aside)).toBe(true);
            }
        }
        // As near by both sides: the first of them.
        expect(to(row)?.path).toEqual([deep(379, 700, 371), foot]);
    });

    it('turns more than once where a corner is not enough', () => {
        // To his left of the farther one, by the right of the nearer one.
        const boxes = [
            ...post([-300, 600], [200, 220]),
            ...post([300, 1400], [360, 380]),
        ];
        const route = to(boxes, [], deep(800, 700, 400));
        expect(route?.path).toEqual([
            deep(621, 700, 221),
            deep(279, 700, 359),
            deep(279, 700, 381),
            deep(800, 700, 400),
        ]);
        for (const thing of boxes) {
            expect(isClear(route?.path ?? [], thing)).toBe(true);
        }
    });

    it('stays in the page', () => {
        // Beyond its right end he would be out of the page, and so he would beyond both ends of a wider one.
        const far = deep(940, 700, 50);
        expect(to(post([300, 990], [2, 18]), [], far)?.path).toEqual([
            deep(279, 700, 19),
            far,
        ]);
        const wall = post([10, 990], [2, 18]);
        expect(to(wall, [], far)).toBeUndefined();
        // Nor by the corners of another, that he can't get to either.
        const inside = post([300, 1400], [30, 45]);
        expect(to([...wall, ...inside], [], far)).toBeUndefined();
    });

    it('is none where what is in the garden is in his way without them too', () => {
        const wall = post([480, 520], [385, 390], 2);
        expect(to([], wall)).toBeUndefined();
        expect(to(row, wall)).toBeUndefined();
    });

    it('squeezes between them and what they touch', () => {
        // Behind the row, whose right end is out of the page, a thing that goes on up to him.
        const behind = (front: number): Route | undefined =>
            to(
                post([300, 1400], [350, 370]),
                post([300, 480], [front, 450], 300),
                deep(530, 700, 440),
            );
        for (const front of [390, 370, 365]) {
            const path = behind(front)?.path ?? [];
            expect(path.map(({ x }) => x)).toEqual([279, 501, 530]);
            for (const { z } of path.slice(0, 2)) {
                expect(z).toBeGreaterThanOrEqual(370);
                expect(z).toBeLessThan(front + 6);
            }
        }
        expect(behind(364)).toBeUndefined();
    });

    it('takes the door nearest to him', () => {
        const spans = [
            { from: 100, to: 200 },
            { from: 400, to: 500 },
        ];
        expect(nearestDoor(spans, 150)).toBe(150);
        expect(nearestDoor(spans, 0)).toBe(100);
        expect(nearestDoor(spans, 290)).toBe(200);
        expect(nearestDoor(spans, 310)).toBe(400);
        expect(nearestDoor(spans, 300)).toBe(200);
        expect(nearestDoor(spans, 900)).toBe(500);
    });
});
