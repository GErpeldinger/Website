import { describe, expect, it } from 'vitest';
import { QUIVER_MS, quiverAt } from '../../../../assets/game/physics/quiver';

// Stuck at (0, 300), its middle 50 px in and 20 over that.
const stuck = (width = 100, height = 80): Parameters<typeof quiverAt>[0] => ({
    spot: { x: 50, y: 280, angle: 0.5 },
    box: { left: 0, right: width, top: 0, bottom: height },
    at: { x: 0, y: 300 },
    span: 30,
});
const turnAt = (ms: number, width?: number, height?: number): number =>
    quiverAt(stuck(width, height), QUIVER_MS - ms).angle - 0.5;

describe('a piece that has just planted itself', () => {
    it('turns about the point where it is stuck', () => {
        const { x, y } = quiverAt(stuck(), QUIVER_MS - 20);
        const turn = turnAt(20);

        expect(Math.abs(turn)).toBeGreaterThan(0.05);
        expect(Math.hypot(x, y - 300)).toBeCloseTo(Math.hypot(50, 20));
        expect(Math.atan2(y - 300, x) - Math.atan2(-20, 50)).toBeCloseTo(turn);
    });

    it('swings from side to side, less and less, for half a second', () => {
        // The peaks of 12 shakes a second.
        const peaks = [0, 1, 2, 3].map((n) =>
            turnAt((1000 / 48) * (1 + 2 * n)),
        );

        expect(peaks.map(Math.sign)).toEqual([1, -1, 1, -1]);
        const heights = peaks.map(Math.abs);
        expect(heights).toEqual(heights.toSorted((a, b) => b - a));
        expect(peaks[0]).toBeCloseTo(0.2 * (1 - 1000 / 48 / QUIVER_MS) ** 2);
        expect(QUIVER_MS).toBe(500);
        expect(quiverAt(stuck(), QUIVER_MS)).toEqual(stuck().spot);
        expect(quiverAt(stuck(), 0)).toEqual(stuck().spot);
    });

    it('turns less the longer it is, across or down', () => {
        const small = turnAt(20);

        expect(turnAt(20, 110)).toBeCloseTo(small);
        expect(turnAt(20, 220)).toBeCloseTo(small / 2);
        expect(turnAt(20, 100, 220)).toBeCloseTo(small / 2);
    });
});
