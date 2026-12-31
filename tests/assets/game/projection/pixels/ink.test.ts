import { describe, expect, it } from 'vitest';
import { looks, type Look } from '../../../../../assets/game/projection/looks';
import {
    between,
    dyeOf,
    each,
    fadedAt,
    hinted,
    inkOf,
    laid,
    litOf,
    matteOf,
    paleAt,
    shareOf,
    smoothstep,
    times,
    type Spot,
} from '../../../../../assets/game/projection/pixels/ink';

const { night, dusk, day } = looks;
const to3 = (values: readonly number[]): number[] =>
    values.map((value) => Number(value.toFixed(3)));
const spot: Spot = { bright: 1, heat: 0.5, light: 0xff8000, strength: 1 };
const LEAF = -0x40c020;

describe('the color of a light', () => {
    it('goes smoothly from one end to the other, either way', () => {
        expect([0, 2, 3, 4, 6, 9].map((x) => smoothstep(2, 6, x))).toEqual([
            0, 0, 0.15625, 0.5, 1, 1,
        ]);
        expect([1, 3, 6].map((x) => smoothstep(6, 2, x))).toEqual([
            1, 0.84375, 0,
        ]);
    });

    it('mixes and scales colors', () => {
        expect(each((i) => i * 2)).toEqual([0, 2, 4]);
        expect(between([0, 1, 2], [1, 1, 0], 0.25)).toEqual([0.25, 1, 1.5]);
        expect(times([1, 2, 3], 2)).toEqual([2, 4, 6]);
    });

    it('pales behind the text, down to less than half its color', () => {
        expect(paleAt(1, 0.3)).toBe(1);
        expect(paleAt(0.3, 0.3)).toBeCloseTo(0.45);
        expect(paleAt(0.65, 0.3)).toBeCloseTo(0.725);
    });

    it('turns cyan far away, but for what is all of its color', () => {
        expect(fadedAt(0.5, 20)).toBe(0.5);
        expect(fadedAt(0.5, 55)).toBeCloseTo(0.35);
        expect(fadedAt(-0.5, 55)).toBeCloseTo(-0.35);
        expect(fadedAt(1, 55)).toBe(1);
        expect(fadedAt(0.99, 55)).toBeCloseTo(0.693);
    });

    it('is its own, or warm as far as the night is on', () => {
        expect(to3(dyeOf(0xff8033, 0, 1))).toEqual([1, 0.502, 0.2]);
        expect(to3(dyeOf(-0xff8033, 0, 1))).toEqual([1, 0.502, 0.2]);
        expect(to3(dyeOf(0x0000ff, 1, 1))).toEqual([1, 0.68, 0.3]);
        expect(to3(dyeOf(0x0000ff, 1, 0.5))).toEqual([0.7, 0.476, 0.51]);
        expect(to3(dyeOf(0x0000ff, 1, 0))).toEqual([0, 0, 1]);
    });

    it('shows more of it the stronger it is', () => {
        expect(shareOf(1, 0, 0)).toBe(1);
        expect(shareOf(0.125, 0, 0)).toBeCloseTo(0.5);
        expect(shareOf(0, 0, 0)).toBe(0);
        expect(shareOf(-0.4, 0, 0)).toBe(0.4);
        expect(shareOf(0.125, 1, 0.9)).toBe(0.9);
        expect(shareOf(0.125, 1, 0.2)).toBeCloseTo(0.5);
    });

    it('is a plant’s own darker one by day alone', () => {
        expect(matteOf(LEAF, 0.5, day)).toBe(1);
        expect(matteOf(LEAF, 0.5 ** 6, day)).toBeCloseTo(0.5);
        expect(matteOf(-LEAF, 0.5, day)).toBe(0);
        expect(matteOf(0, 0.5, day)).toBe(0);
        expect(matteOf(LEAF, 0.5, { ...day, over: 0 })).toBe(0);
        expect(matteOf(LEAF, 0.5, dusk)).toBe(0);
        expect(matteOf(LEAF, 0.5, { ...day, night: 0.25 })).toBe(0.75);
    });
});

describe('a dot or a line', () => {
    const lit = (more: Partial<Spot>, look: Look = night, keep = 1): number[] =>
        to3(litOf({ ...spot, ...more }, keep, look));

    it('goes from deep blue to white as it heats', () => {
        const heats = [0, 0.25, 0.5, 0.75, 1, 1.4];
        expect(heats.map((heat) => lit({ heat, strength: 0 }))).toEqual([
            [0.032, 0.284, 0.651],
            [0.079, 0.541, 0.851],
            [0.126, 0.798, 1.05],
            [0.551, 0.919, 1.05],
            [0.977, 1.04, 1.05],
            [0.977, 1.04, 1.05],
        ]);
    });

    it('does so in its own color, whose shadows keep some cyan', () => {
        const heats = [0, 0.25, 0.5, 0.75, 1];
        expect(heats.map((heat) => lit({ heat }))).toMatchSnapshot();
        expect(lit({ heat: 0.5 })).toEqual([1.208, 0.606, 0]);
        // A little more of it by day.
        expect(lit({ heat: 0.5 }, { ...day, power: 1 })).toEqual([
            1.188, 0.596, 0,
        ]);
    });

    it('is as bright as it says, by the power of the hour', () => {
        const [red] = litOf(spot, 1, night);
        const [half] = litOf({ ...spot, bright: 0.5 }, 1, night);
        expect(half).toBeCloseTo(red / 2);
        const [strong] = litOf(spot, 1, { ...night, power: 2.1 });
        expect(strong).toBeCloseTo(red * 2);
    });

    it('keeps less of its color behind the text', () => {
        expect(lit({}, night, 0)).toEqual(lit({ strength: 0 }));
        expect(lit({}, night, 0.5)).toEqual([0.667, 0.702, 0.525]);
    });

    it('glows at night above 2, and warmly above 4', () => {
        const heats = [1.49, 1.5, 2, 2.5, 3.49, 3.5, 4, 4.5, 5];
        expect(
            [night, day].map((look) =>
                heats.map((heat) => lit({ heat, strength: 0 }, look)),
            ),
        ).toMatchSnapshot();
        // Off by day: as any other line.
        expect(lit({ heat: 2.5 }, day)).toEqual(lit({ heat: 0.5 }, day));
    });

    it('is matte on a plant by day, whatever its heat', () => {
        const leaf = { light: LEAF, strength: 0.5 };
        expect(lit({ ...leaf, heat: 0.9 }, day)).toEqual(
            lit({ ...leaf, heat: 0.1 }, day),
        );
        expect(lit({ ...leaf, heat: 0.9 }, day, 0)).toEqual(
            lit({ ...leaf, heat: 0.9 }, day, 1),
        );
        expect(lit({ ...leaf, heat: 0.9 }, dusk)).not.toEqual(
            lit({ ...leaf, heat: 0.1 }, dusk),
        );
    });

    it('takes the hint of its wall', () => {
        expect(hinted({ ...spot, strength: -0.5 })).toEqual({
            ...spot,
            bright: 0.8 * 0.2,
            strength: -1,
        });
        const none = hinted({ ...spot, strength: 0 });
        expect(none.bright).toBe(1);
        expect(none.strength).toBeCloseTo(-0.741);
        expect(hinted(spot)).toBe(spot);
    });
});

describe('what a light leaves on the page', () => {
    it('keeps its hue, darker on a leaf', () => {
        const ink = inkOf([0.2, 0.4, 0.1], 0);
        expect(ink.most).toBe(0.4);
        expect(ink.matte).toBe(0);
        expect(to3(ink.body)).toEqual([0.5, 1, 0.25]);
        expect(to3(inkOf([0.2, 0.4, 0.1], 1).body)).toEqual([
            0.211, 0.64, 0.07,
        ]);
        // A pale one is lightened instead.
        expect(to3(inkOf([0.8, 0.8, 1], 1).body)).toEqual([0.535, 0.535, 0.64]);
        expect(to3(inkOf([0.6, 0.8, 1], 1).body)).toMatchSnapshot();
        expect(inkOf([0, 0, 0], 1).body).toEqual([0, 0, 0]);
    });

    it('is only added to a dark sky', () => {
        const ink = inkOf([0.2, 0.4, 0.1], 0);
        expect(to3(laid(ink, 0.5, night))).toEqual([0.1, 0.2, 0.05, 0.2]);
        expect(to3(laid(ink, 0.5, night, 1.8))).toEqual([0.1, 0.2, 0.05, 0.36]);
    });

    it('covers a bright one', () => {
        const ink = inkOf([0.2, 0.4, 0.1], 0);
        // 0.2 of light, 1.45 times as dense: 0.29 of it covers, for 0.6 of the whole.
        expect(to3(laid(ink, 0.5, day))).toEqual([0.127, 0.254, 0.064, 0.254]);
        expect(to3(laid(ink, 0.5, day, 1.8))).toEqual([
            0.197, 0.393, 0.098, 0.457,
        ]);
        expect(to3(laid(ink, 0.5, day, 0.9))).toEqual([
            0.127, 0.254, 0.064, 0.246,
        ]);
        expect(to3(laid(ink, 9, day))).toEqual([1.02, 2.04, 0.51, 2.04]);
    });

    it('covers it whole with a leaf, half as densely again', () => {
        const ink = inkOf([0.2, 0.4, 0.1], 1);
        const [, green, , covers] = laid(ink, 0.5, day);
        expect(covers).toBeCloseTo(0.435);
        expect(green).toBeCloseTo(0.435 * 0.64);
        expect(laid(ink, 9, day)[3]).toBe(1);
        const half = inkOf([0.2, 0.4, 0.1], 0.5);
        expect(to3(laid(half, 0.5, day))).toMatchSnapshot();
        expect(to3(laid(half, 0.5, { ...day, over: 0.3 }))).toMatchSnapshot();
    });
});
