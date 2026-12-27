import { describe, expect, it } from 'vitest';
import {
    apart,
    OVERHEAD,
    slots,
    sway,
} from '../../../../assets/game/motor/stack';

describe('a stack', () => {
    it('has its bottom piece where he holds a single one, and the others on it, overlapping', () => {
        expect(slots([])).toEqual([]);
        expect(slots([200])).toEqual([OVERHEAD]);
        expect(OVERHEAD).toEqual({ x: 0, y: -52 });

        // Half of each height, less the overlap.
        const ys = slots([40, 20, 60]).map(({ y }) => y);
        expect(ys[0]).toBe(-52);
        expect(ys[1]).toBeCloseTo(-52 - 18);
        expect(ys[2]).toBeCloseTo(-52 - 18 - 24);
        expect(slots([40, 20, 60]).map(({ x }) => x)).toEqual([0, 0, 0]);
    });
});

describe('a stack that comes apart', () => {
    it('goes to one side then the other, the higher the further', () => {
        expect([0, 1, 2, 3, 4].map(apart)).toEqual([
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
                    (_, tenth) => sway(level, tenth * 10).x,
                ),
            );

        expect(sway(0, 175).x).toBeCloseTo(0);
        expect(sway(0, 175).angle).toBeCloseTo(0);
        expect(most(1)).toBeCloseTo(0.9, 1);
        expect(most(2)).toBeCloseTo(3.6, 1);
        expect(most(4)).toBeCloseTo(14.4, 1);
    });

    it('goes over and back every 0.7 s, the higher ones later', () => {
        // The second piece is at its furthest half a radian after a quarter of a sway.
        const late = ((Math.PI / 2 + 0.5) / (2 * Math.PI)) * 700;

        expect(sway(1, late).x).toBeCloseTo(0.9);
        expect(sway(1, late).angle).toBeCloseTo(0.04);
        expect(sway(1, late + 350).x).toBeCloseTo(-0.9);
        expect(sway(1, late + 700).x).toBeCloseTo(0.9);
        expect(sway(3, late + (1 / (2 * Math.PI)) * 700).angle).toBeCloseTo(
            0.12,
        );
    });
});
