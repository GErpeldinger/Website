import { describe, expect, it } from 'vitest';
import {
    apart,
    OVERHEAD,
    slots,
    sway,
} from '../../../../assets/game/motor/stack';

describe('a stack', () => {
    it('has its bottom piece where he holds a single one, and the others on it, overlapping', () => {
        expect(slots([], 1)).toEqual([]);
        expect(slots([200], 1)).toEqual([OVERHEAD]);
        expect(OVERHEAD).toEqual({ x: 0, y: -52 });

        // Half of each height, less the overlap.
        const ys = slots([40, 20, 60], 1).map(({ y }) => y);
        expect(ys[0]).toBe(-52);
        expect(ys[1]).toBeCloseTo(-52 - 18);
        expect(ys[2]).toBeCloseTo(-52 - 18 - 24);
        expect(slots([40, 20, 60], 1).map(({ x }) => x)).toEqual([0, 0, 0]);
    });
});

describe('a stack that comes apart', () => {
    it('goes to one side then the other, the higher the further', () => {
        expect([0, 1, 2, 3, 4].map((level) => apart(level, 1))).toEqual([
            { x: -30, angle: -0.5 },
            { x: 35, angle: 0.5 },
            { x: -40, angle: -0.5 },
            { x: 45, angle: 0.5 },
            { x: -50, angle: -0.5 },
        ]);
    });
});

describe('its sway', () => {
    it('leaves the one he holds still, and leans the others more the higher they are', () => {
        const most = (level: number): number =>
            Math.max(
                ...Array.from(
                    { length: 70 },
                    (_, tenth) => sway(level, tenth * 10, 1).x,
                ),
            );

        expect(sway(0, 175, 1).x).toBeCloseTo(0);
        expect(sway(0, 175, 1).angle).toBeCloseTo(0);
        expect(most(1)).toBeCloseTo(0.9, 1);
        expect(most(2)).toBeCloseTo(3.6, 1);
        expect(most(4)).toBeCloseTo(14.4, 1);
    });

    it('goes over and back every 0.7 s, the higher ones later', () => {
        // The second piece is at its furthest half a radian after a quarter of a sway.
        const late = ((Math.PI / 2 + 0.5) / (2 * Math.PI)) * 700;

        expect(sway(1, late, 1).x).toBeCloseTo(0.9);
        expect(sway(1, late, 1).angle).toBeCloseTo(0.04);
        expect(sway(1, late + 350, 1).x).toBeCloseTo(-0.9);
        expect(sway(1, late + 700, 1).x).toBeCloseTo(0.9);
        expect(sway(3, late + (1 / (2 * Math.PI)) * 700, 1).angle).toBeCloseTo(
            0.12,
        );
    });
});

describe('that of one half as big again', () => {
    it('is as high over him, and its pieces are what they are', () => {
        const ys = slots([40, 20], 1.5).map(({ y }) => y);
        expect(ys[0]).toBe(-78);
        expect(ys[1]).toBeCloseTo(-78 - 18);
    });

    it('comes apart and sways as far for him, and leans no more', () => {
        expect(apart(1, 1.5)).toEqual({ x: 52.5, angle: 0.5 });
        const [his, other] = [sway(2, 200, 1), sway(2, 200, 1.5)];
        expect(other.x).toBeCloseTo(1.5 * his.x);
        expect(other.angle).toBe(his.angle);
    });
});
