import { describe, expect, it } from 'vitest';
import {
    endOf,
    flown,
    isOver,
    placeOf,
    sitsAt,
    type Places,
    type Stop,
    type Trip,
} from '../../../../../assets/game/hologram/line/trips';

const seat = { x: 800, y: 300, metre: 100 };
const perch = { x: 400, y: 500, metre: 50 };
const far = { x: 600, y: 340, metre: 4 };
const places: Places = {
    width: 1000,
    seats: [seat],
    perches: [undefined, perch],
    beyond: [far],
};
const side = (isLeft: boolean): Stop => ({ at: 'side', isLeft, high: 60 });
const WIRE: Stop = { at: 'wire' };
const PERCH: Stop = { at: 'perch', perch: 1 };
const BEYOND: Stop = { at: 'beyond', way: 0 };

const trip = (from: Stop, to: Stop): Trip => ({
    from,
    to,
    since: 1000,
    lasts: 1000,
});
const at = (from: Stop, to: Stop, part: number): ReturnType<typeof flown> => {
    const [start = seat, end = seat] = [from, to].map((stop) =>
        placeOf(stop, 0, places),
    );
    return flown(trip(from, to), [start, end], 1000 + part * 1000);
};

describe('where a swallow can be', () => {
    it('is a place of the page', () => {
        expect(placeOf(WIRE, 0, places)).toBe(seat);
        expect(placeOf(PERCH, 0, places)).toBe(perch);
        expect(placeOf(BEYOND, 0, places)).toBe(far);
        expect(placeOf(side(true), 0, places)).toEqual({
            x: -40,
            y: 240,
            metre: 100,
        });
        expect(placeOf(side(false), 0, places)).toMatchObject({ x: 1040 });
        expect(placeOf({ at: 'air', place: far }, 0, places)).toBe(far);
    });

    it('is nowhere without its seat, or its perch', () => {
        expect(placeOf(WIRE, 1, places)).toBeUndefined();
        expect(placeOf(side(true), 1, places)).toBeUndefined();
        expect(placeOf({ at: 'perch', perch: 0 }, 0, places)).toBeUndefined();
    });

    it('is a seat for the wire and the perches alone', () => {
        expect([WIRE, PERCH].map(sitsAt)).toEqual([true, true]);
        expect(
            [side(true), BEYOND, { at: 'air', place: far } as const].map(
                sitsAt,
            ),
        ).toEqual([false, false, false]);
    });
});

describe('a flight', () => {
    it('begins and ends where it says', () => {
        expect(endOf(trip(WIRE, PERCH))).toBe(2000);
        expect(isOver(trip(WIRE, PERCH), 1999)).toBe(false);
        expect(isOver(trip(WIRE, PERCH), 2000)).toBe(true);
        for (const [from, to] of [
            [WIRE, PERCH],
            [WIRE, BEYOND],
            [BEYOND, WIRE],
            [side(true), WIRE],
            [PERCH, side(false)],
        ] as const) {
            const [start, end] = [at(from, to, -1), at(from, to, 2)];
            expect(start.x).toBeCloseTo(placeOf(from, 0, places)?.x ?? NaN);
            expect(start.y).toBeCloseTo(placeOf(from, 0, places)?.y ?? NaN);
            expect(end.x).toBeCloseTo(placeOf(to, 0, places)?.x ?? NaN);
            expect(end.y).toBeCloseTo(placeOf(to, 0, places)?.y ?? NaN);
            expect(end.metre).toBeCloseTo(placeOf(to, 0, places)?.metre ?? NaN);
        }
    });

    it('goes over in one from a seat to another, at ease', () => {
        // Half way in the scene, it is twice as far from the far one, which weighs less.
        const half = at(WIRE, PERCH, 0.5);
        expect(half.metre).toBeCloseTo(1 / 0.015);
        expect(half.x).toBeCloseTo((800 / 100 + 400 / 50) / 2 / 0.015);
        const straight = (300 / 100 + 500 / 50) / 2 / 0.015;
        expect(half.y).toBeCloseTo(straight - 0.7 * half.metre);
        // As slow at one end as at the other.
        expect(1 / at(WIRE, PERCH, 0.25).metre).toBeCloseTo(
            0.01 + 0.01 * (3 / 16 - 2 / 64),
        );
        expect(1 / at(WIRE, PERCH, 0.75).metre).toBeCloseTo(
            0.02 - 0.01 * (3 / 16 - 2 / 64),
        );
    });

    it('gathers speed as it goes away, smaller and smaller', () => {
        const half = at(WIRE, BEYOND, 0.5);
        const depth = 0.01 + (0.25 - 0.01) / 4;
        expect(1 / half.metre).toBeCloseTo(depth);
        // At the bottom of its second bound, a quarter as deep as the last ones.
        const straight = (3 + (340 / 4 - 3) / 4) / depth;
        expect(half.y).toBeCloseTo(straight + (0.14 / 4) * half.metre);
    });

    it('slows as it comes back', () => {
        const half = at(BEYOND, WIRE, 0.5);
        expect(1 / half.metre).toBeCloseTo(0.01 + (0.25 - 0.01) / 4);
    });

    it('has its tail shown more or less from one end to the other', () => {
        const flat = { ...perch, hangs: 0.4 };
        const shown = (
            ends: [typeof flat, typeof seat],
            now: number,
        ): unknown => flown(trip(PERCH, WIRE), ends, now).hangs;
        expect(shown([flat, seat], 1000)).toBeCloseTo(0.4);
        expect(shown([flat, seat], 1500)).toBeCloseTo(0.7);
        expect(shown([flat, seat], 2000)).toBeCloseTo(1);
        expect(flown(trip(WIRE, PERCH), [seat, flat], 2000).hangs).toBeCloseTo(
            0.4,
        );
    });

    it('looks the way it goes', () => {
        expect(at(WIRE, PERCH, 0.5).facing).toBe(-1);
        expect(at(PERCH, WIRE, 0.5).facing).toBe(1);
        expect(at(WIRE, WIRE, 0.5).facing).toBe(1);
    });

    it('is upright as it takes off and as it lands only', () => {
        const flies = (from: Stop, to: Stop): boolean[] =>
            [0.125, 0.126, 0.874, 0.875].map(
                (part) => at(from, to, part).flies,
            );
        expect(flies(WIRE, PERCH)).toEqual([false, true, true, false]);
        expect(flies(PERCH, BEYOND)).toEqual([false, true, true, true]);
        expect(flies(side(true), WIRE)).toEqual([true, true, true, false]);
        expect(flies(BEYOND, side(true))).toEqual([true, true, true, true]);
    });
});
