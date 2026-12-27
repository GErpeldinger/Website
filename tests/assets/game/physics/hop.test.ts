import { describe, expect, it } from 'vitest';
import { arcHeight, arcTime } from '../../../../assets/game/physics/arc';
import { hopAt, hopTime } from '../../../../assets/game/physics/hop';

// It lies flat: its centre is lower than once it stands.
const trip = (
    across: number,
): Parameters<typeof hopTime>[0] & { home: { x: number; y: number } } => ({
    from: { x: 500, y: 690 },
    home: { x: 500 + across, y: 200 },
    stood: 660,
});
const LEAP = arcTime(660, 200);

describe('hopping home', () => {
    it('stands up first, with a small jump, where it lay', () => {
        const at = (ms: number): unknown => hopAt(trip(400), ms);

        expect(at(0)).toEqual({ part: 0, y: 690, upright: 0 });
        expect(at(120)).toEqual({ part: 0, y: 675 - 14, upright: 0.5 });
        expect(at(60)).toEqual({
            part: 0,
            y: expect.closeTo(682.5 - 14 * Math.SQRT1_2, 6) as number,
            upright: 0.25,
        });
        expect(at(240)).toEqual({
            part: 0,
            y: expect.closeTo(660, 6) as number,
            upright: 1,
        });
    });

    it.each([
        [0, 0],
        [149, 0],
        [150, 1],
        [-449, 2],
        [450, 3],
        [600, 4],
        [2000, 4],
    ])('covers %i px in %i bounds and a leap', (across, bounds) => {
        expect(hopTime(trip(across))).toBeCloseTo(240 + bounds * 200 + LEAP, 6);
    });

    it('bounds along the floor, then leaps into place, at one speed across', () => {
        const way = trip(300);
        const at = (ms: number): ReturnType<typeof hopAt> =>
            hopAt(way, 240 + ms);

        for (const start of [0, 200]) {
            expect(at(start).y).toBeCloseTo(660, 6);
            expect(at(start + 50).y).toBeCloseTo(660 - 34 * Math.SQRT1_2, 6);
            expect(at(start + 100).y).toBeCloseTo(626, 6);
        }
        for (const inAir of [0, 100, 200, LEAP]) {
            expect(at(400 + inAir).y).toBeCloseTo(
                arcHeight(660, 200, inAir),
                6,
            );
        }
        for (const ms of [0, 100, 400, 700, 400 + LEAP]) {
            expect(at(ms).part).toBeCloseTo(ms / (400 + LEAP), 6);
            expect(at(ms).upright).toBe(1);
        }
    });
});
