import { describe, expect, it } from 'vitest';
import {
    Plate,
    type Setting,
} from '../../../../../assets/game/projection/pixels/plate';
import { pixelOf, settingOf } from './stage';

const plateOf = (more: Partial<Setting> = {}): Plate =>
    new Plate(settingOf(more));

describe('a plate', () => {
    it('holds the page down to its road', () => {
        const { wide, high, pixels, bytes, depths, quiet } = plateOf();
        expect([wide, high, pixels]).toEqual([80, 50, 1]);
        expect([bytes, depths, quiet].map(({ length }) => length)).toEqual([
            16_000, 4000, 4000,
        ]);
        expect(depths.every((depth) => depth === 1)).toBe(true);
        expect(quiet.every((light) => light === 1)).toBe(true);
        const sharp = plateOf({ pixels: 1.51 });
        expect([sharp.wide, sharp.high, sharp.pixels]).toEqual([121, 76, 1.51]);
    });

    it('dims one line of light in two, from the bottom of the page', () => {
        const dim = (pixels: number): string =>
            [...plateOf({ pixels }).scan]
                .map((light) => (light === 1 ? '#' : '.'))
                .join('');
        expect(plateOf().scan[0]).toBe(1);
        expect(plateOf().scan[2]).toBeCloseTo(0.84);
        expect(dim(1).slice(0, 9)).toBe('##.##.##.');
        expect(dim(2).slice(0, 12)).toBe('###...###...');
    });

    it('lays a light over what is there', () => {
        const plate = plateOf();
        plate.lay(81, [0.2, 0.4, 0.6, 0.5]);
        expect(pixelOf(plate, 1, 1)).toEqual([51, 102, 153, 128]);
        plate.lay(81, [0.4, 0, 0.2, 0.25]);
        expect(pixelOf(plate, 1, 1)).toEqual([140, 76, 166, 160]);
        expect(pixelOf(plate, 0, 1)).toEqual([0, 0, 0, 0]);
        expect(pixelOf(plate, 2, 1)).toEqual([0, 0, 0, 0]);
    });

    it('is never brighter than white', () => {
        const plate = plateOf();
        plate.lay(0, [0.2, 0.2, 0.2, 0.2]);
        plate.lay(0, [3, 2, 1.5, 4]);
        expect(pixelOf(plate, 0, 0)).toEqual([255, 255, 255, 255]);
        plate.lay(0, [0, 0, 0, 4]);
        expect(pixelOf(plate, 0, 0)).toEqual([0, 0, 0, 255]);
    });

    it('gives a canvas its colors, on the rows asked for', () => {
        const plate = plateOf();
        for (const at of [79, 80, 239, 240]) {
            plate.lay(at, [0.1, 0.2, 0.4, 0.5]);
        }
        plate.lay(81, [0.1, 0.4, 0.2, 0.05]);
        const before = pixelOf(plate, 79, 0);
        plate.develop(1, 3);
        expect(pixelOf(plate, 79, 0)).toEqual(before);
        expect(pixelOf(plate, 0, 3)).toEqual(before);
        expect(pixelOf(plate, 0, 1)).toEqual([52, 102, 203, 128]);
        expect(pixelOf(plate, 79, 2)).toEqual([52, 102, 203, 128]);
        expect(pixelOf(plate, 5, 1)).toEqual([0, 0, 0, 0]);
        // Brighter than what it covers with: it covers with its brightness.
        expect(pixelOf(plate, 1, 1)).toEqual([65, 255, 128, 102]);
    });

    it('keeps the hue of what is brighter than its cover, whatever channel leads', () => {
        const plate = plateOf();
        plate.lay(0, [0.4, 0.2, 0.1, 0]);
        plate.lay(1, [0.1, 0.2, 0.4, 0]);
        plate.develop(0, 1);
        expect(pixelOf(plate, 0, 0)).toEqual([255, 128, 65, 102]);
        expect(pixelOf(plate, 1, 0)).toEqual([65, 128, 255, 102]);
    });

    it('shows what is in the picture and behind nothing', () => {
        const plate = plateOf();
        plate.depths[7] = 0.5;
        expect(plate.shows(7, 0.5)).toBe(true);
        expect(plate.shows(7, 0.51)).toBe(false);
        expect(plate.shows(7, -1)).toBe(true);
        expect(plate.shows(7, -1.01)).toBe(false);
        expect(plate.shows(8, 1)).toBe(true);
    });

    it('knows the pixel at a point', () => {
        const plate = plateOf();
        expect(plate.pixelAt(0, 0)).toBe(0);
        expect(plate.pixelAt(3.9, 2.9)).toBe(163);
        expect(plate.pixelAt(79.9, 49.9)).toBe(3999);
        for (const [x, y] of [
            [-0.1, 3],
            [80, 3],
            [3, -0.1],
            [3, 50],
        ] as const) {
            expect(plate.pixelAt(x, y)).toBeUndefined();
        }
    });
});

describe('the light behind a text', () => {
    const { view } = settingOf();
    const wide = { ...view, width: 300, ground: 200, height: 220 };
    const hushed = (
        boxes: number[][],
        pixels = 1,
    ): ((x: number, y: number) => number) => {
        const plate = plateOf({ view: wide, pixels });
        for (const box of boxes) {
            plate.hush(box, 0.3);
        }
        return (x, y) =>
            Number((plate.quiet[y * plate.wide + x] ?? 0).toFixed(3));
    };

    it('dims to the least it may, and comes back 46 px away on each side', () => {
        const at = hushed([[100, 80, 60, 20]]);
        expect([at(100, 80), at(159, 99), at(130, 90)]).toEqual([
            0.3, 0.3, 0.3,
        ]);
        // 23 px away it is half there.
        expect([
            at(76, 90),
            at(77, 90),
            at(182, 90),
            at(183, 90),
            at(130, 56),
            at(130, 57),
            at(130, 122),
            at(130, 123),
        ]).toEqual([0.661, 0.639, 0.639, 0.661, 0.661, 0.639, 0.639, 0.661]);
        // Round at the corners.
        expect(at(67, 47)).toBe(1);
        expect(at(76, 56)).toBeGreaterThan(at(76, 90));
        expect([at(53, 90), at(206, 90), at(130, 33), at(130, 146)]).toEqual([
            1, 1, 1, 1,
        ]);
        expect(at(55, 90)).toBeLessThan(1);
    });

    it('takes the dimmer of two', () => {
        const [one, other, both] = [
            [[20, 20, 40, 10]],
            [[90, 20, 40, 10]],
            [
                [20, 20, 40, 10],
                [90, 20, 40, 10],
            ],
        ].map((boxes) => hushed(boxes));
        for (const x of [30, 70, 76, 80, 110]) {
            expect(both?.(x, 25)).toBe(
                Math.min(one?.(x, 25) ?? 0, other?.(x, 25) ?? 0),
            );
        }
    });

    it('follows the pixels of the plate', () => {
        expect(hushed([[100, 80, 60, 20]], 2)(153, 181)).toBe(0.656);
    });

    it('keeps to the plate, and takes no text for a box without width', () => {
        const at = hushed([
            [-20, -20, 30, 30],
            [290, 190, 40, 40],
        ]);
        expect([at(0, 0), at(299, 199)]).toEqual([0.3, 0.3]);
        // The end of a row is not the start of the next.
        expect([at(299, 20), at(0, 180)]).toEqual([1, 1]);
        expect(hushed([[0, 0, 0, 0]])(0, 0)).toBe(1);
        expect(hushed([[]])(0, 0)).toBe(1);
    });
});
