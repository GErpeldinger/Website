import { describe, expect, it } from 'vitest';
import type { Pen } from '../../../../../assets/game/projection/pen';
import { drawGround } from '../../../../../assets/game/projection/shapes/ground';
import { dotsOf, linesOf, penOf, printOf } from '../picture';

let pauses = 0;
const drawn = (density = 1): ReturnType<Pen['picture']> => {
    const pen = penOf(density);
    const work = drawGround(pen, {
        sides: [
            [
                [0, 4],
                [1, 0],
                [1, -4],
            ],
            [
                [4, 4],
                [3, 0],
                [6, -4],
            ],
        ],
        drive: 'red',
        color: 'leaf',
        camera: { eye: [2, 1, -10], yaw: 0, focus: 1 },
        road: 5,
    });
    pauses = [...work].length;
    return pen.picture();
};

describe('drawGround', () => {
    const picture = drawn();
    const gravel = dotsOf(picture).filter(({ ink }) => ink[1] === 1);
    const grass = dotsOf(picture).filter(({ ink }) => ink[1] === 0.5);
    // The wobble of the edges is 14 cm at most.
    const between = (x: number, left: number, right: number): boolean =>
        x > left - 0.15 && x < right + 0.15;

    it('lays gravel between the two sides, and grass on the rest', () => {
        const near = ({ at }: { at: readonly number[] }): boolean =>
            Math.abs((at[2] ?? 0) + 1) < 0.5;
        expect(gravel.filter(near).length).toBeGreaterThan(50);
        for (const { at } of gravel) {
            expect(at[1]).toBe(-0.5);
            expect(at[2]).toBeLessThan(3.7);
        }
        for (const { at } of gravel.filter(near)) {
            expect(between(at[0], 1, 4.2)).toBe(true);
        }
        for (const { at } of grass.filter(near)) {
            expect(between(at[0], 1.3, 2.7)).toBe(false);
        }
    });

    it('covers the floor from the road to far away, evenly on the page', () => {
        const slopes = [...gravel, ...grass].map(
            ({ at }) => 1.5 / (at[2] + 10),
        );
        // The road is 5 m from the eye, 1.5 m above the floor.
        expect(Math.max(...slopes)).toBeLessThanOrEqual(0.3 + 1e-6);
        expect(Math.max(...slopes)).toBeGreaterThan(0.29);
        expect(Math.min(...slopes)).toBeCloseTo(0.027, 2);
        const lower = slopes.filter((slope) => slope > 0.16).length;
        expect(lower / slopes.length).toBeGreaterThan(0.35);
    });

    it('stands blades in the grass, and draws its edge', () => {
        const lines = linesOf(picture);
        expect(lines.every(({ ink }) => ink[1] === 0.5)).toBe(true);
        const blades = lines.filter(({ from, to }) => to[1] > from[1]);
        // Eight lines for each part of a side.
        expect(lines.length - blades.length).toBe(32);
        for (const { from, to } of blades) {
            expect(to[1] - from[1]).toBeGreaterThan(0.049);
            expect(to[1] - from[1]).toBeLessThan(0.151);
        }
    });

    it('pauses each thousand dots', () => {
        drawn(0.5);
        expect(pauses).toBe(12);
    });

    it('keeps the picture settled', () => {
        expect([picture, drawn(0.4)].map(printOf)).toMatchSnapshot();
    });
});
