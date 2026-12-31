import { describe, expect, it } from 'vitest';
import { looks } from '../../../../../assets/game/projection/looks';
import { paintGrains } from '../../../../../assets/game/projection/pixels/grains';
import { depthOf } from '../../../../../assets/game/projection/pixels/lens';
import type {
    Plate,
    Setting,
} from '../../../../../assets/game/projection/pixels/plate';
import { litOn, painted, pixelOf, printOf, settingOf } from './stage';

interface Dot {
    at?: [x: number, y: number, z: number];
    size?: number;
    bright?: number;
    heat?: number;
    light?: number;
    strength?: number;
}

// In the middle of a pixel, on a row that is not dimmed.
const MIDDLE: [number, number, number] = [0.05, -0.05, 10];
const dotsOf = (dots: readonly Dot[]): Float32Array =>
    Float32Array.from(
        dots.flatMap(
            ({
                at = MIDDLE,
                size = 1,
                bright = 1,
                heat = 0.5,
                light = 0xff0000,
                strength = 1,
            }) => [...at, size, bright, heat, 0.5, light, strength],
        ),
    );
const grainsOn = (
    dots: readonly Dot[],
    more: Partial<Setting> = {},
    before?: (plate: Plate) => void,
): Plate => {
    const setting = settingOf(more);
    return painted(
        setting,
        (plate, lens) => paintGrains(plate, dotsOf(dots), lens, setting),
        before,
    );
};
const redOf = (plate: Plate, x: number, y: number): number =>
    pixelOf(plate, x, y)[0] ?? 0;

describe('the dots', () => {
    it('are round, and fade at their edge', () => {
        const plate = grainsOn([{ size: 5 }]);
        expect(litOn(plate)).toHaveLength(21);
        expect(redOf(plate, 40, 25)).toBe(255);
        expect(redOf(plate, 41, 25)).toBe(255);
        expect(redOf(plate, 42, 25)).toBeLessThan(230);
        expect(redOf(plate, 42, 25)).toBeGreaterThan(60);
        expect(redOf(plate, 38, 25)).toBe(redOf(plate, 42, 25));
        expect(redOf(plate, 42, 27)).toBe(0);
    });

    it('are bigger near than far, within limits', () => {
        const wide = (z: number, more: Partial<Setting> = {}): number =>
            litOn(
                grainsOn([{ at: [0.005 * z, -0.005 * z, z], size: 10 }], more),
            ).filter(([, y]) => y === 25).length;
        expect([3.2, 5, 10, 14, 90].map((z) => wide(z))).toEqual([
            17, 15, 11, 9, 9,
        ]);
        const { view } = settingOf();
        expect(wide(10, { view: { ...view, grain: 2 } })).toBe(21);
        expect(
            wide(10, { camera: { eye: [0, 0, 0], yaw: 0, focus: 20 } }),
        ).toBe(15);
    });

    it('are dimmer when they are thinner than a pixel', () => {
        const half = grainsOn([{ size: 0.5, light: 0x400000 }]);
        const one = grainsOn([{ size: 1, light: 0x400000 }]);
        expect(litOn(half)).toEqual([[40, 25]]);
        expect(redOf(half, 40, 25)).toBeCloseTo(redOf(one, 40, 25) / 4, -1);
    });

    it('go behind what is nearer, and stay on what they are drawn on', () => {
        const at = (depth: number): number =>
            litOn(
                grainsOn([{}], {}, (plate) => {
                    plate.depths.fill(depth);
                }),
            ).length;
        expect(at(depthOf(10))).toBe(1);
        expect(at(depthOf(9.8))).toBe(0);
        expect(litOn(grainsOn([{ at: [0, 0, 2] }]))).toEqual([]);
    });

    it('are left out with their middle, and cut at the edges', () => {
        const columns = (x: number, y = 0.05): number[][] =>
            litOn(grainsOn([{ at: [x, y, 10], size: 5 }]));
        expect(columns(-4.02)).toEqual([]);
        expect(columns(4.02)).toEqual([]);
        expect(columns(0, 2.52)).toEqual([]);
        expect(columns(0, -2.52)).toEqual([]);
        for (const lit of [
            columns(-3.95),
            columns(3.95),
            columns(0.05, 2.45),
            columns(0.05, -2.45),
        ]) {
            expect(lit).toHaveLength(13);
        }
    });

    it('dim behind the text and on one row in two', () => {
        const dot = { light: 0x400000 };
        const full = redOf(grainsOn([dot]), 40, 25);
        const calm = grainsOn([dot], {}, (plate) => {
            plate.quiet[25 * 80 + 40] = 0.3;
        });
        expect(redOf(calm, 40, 25) / full).toBeLessThan(0.31);
        const dimmer = grainsOn([{ ...dot, at: [0.05, -0.15, 10] }]);
        expect(redOf(dimmer, 40, 26) / full).toBeCloseTo(0.84, 1);
    });

    it('keep their picture settled', () => {
        const dots: Dot[] = [
            { at: [-1, 1, 9], size: 3, light: 0x3377ff, strength: 0.4 },
            { at: [1, 0.7, 14], size: 4, strength: 0 },
            { at: [-2, -1, 40], size: 6, light: -0x30a030, strength: 0.5 },
            { at: [2, -1.3, 12], size: 2.4, heat: 4.4, strength: -0.5 },
            { at: [2.03, -1.32, 12], size: 5.2, heat: 2.7, bright: 0.4 },
        ];
        const hush = (plate: Plate): void => {
            plate.quiet.fill(0.6, 0, plate.quiet.length / 2);
        };
        expect(
            Object.values(looks).flatMap((look) =>
                [0.7, 1, 1.5, 2].map((pixels) =>
                    printOf(grainsOn(dots, { look, pixels }, hush)),
                ),
            ),
        ).toMatchSnapshot();
    });

    it('stop for the page each 512 of them', () => {
        const setting = settingOf();
        const pauses = (count: number): number => {
            let all = 0;
            painted(setting, function* (plate, lens) {
                const dots = dotsOf(Array.from({ length: count }, () => ({})));
                for (const pause of paintGrains(plate, dots, lens, setting)) {
                    all += 1;
                    yield pause;
                }
            });
            return all;
        };
        expect([0, 1, 512, 513].map(pauses)).toEqual([0, 1, 1, 2]);
    });
});
