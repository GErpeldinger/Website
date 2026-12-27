import { describe, expect, it } from 'vitest';
import {
    drawBare,
    drawHedge,
    drawIvy,
    drawPine,
    drawPoplar,
} from '../../../../../assets/game/projection/shapes/plants';
import type { Pen } from '../../../../../assets/game/projection/pen';
import { dotsOf, hullOf, linesOf, penOf, printOf } from '../picture';

const drawn = (
    draw: (pen: Pen) => void,
    density = 1,
): ReturnType<Pen['picture']> => {
    const pen = penOf(density);
    draw(pen);
    return pen.picture();
};
const reach = (picture: ReturnType<Pen['picture']>, axis: 0 | 1): number[] => {
    const all = dotsOf(picture).map(({ at }) => at[axis]);
    return [Math.min(...all), Math.max(...all)];
};
const mean = (values: number[]): number =>
    values.reduce((sum, value) => sum + value, 0) / values.length;

describe('drawPine', () => {
    const pine = (z: number, density = 1): ReturnType<Pen['picture']> =>
        drawn((pen) => {
            drawPine(pen, [5, z, 8], 1);
        }, density);

    it('stands on its place, wider at its foot', () => {
        const [low = 0, high = 0] = reach(pine(20), 1);
        expect(low).toBeGreaterThan(0);
        expect(high).toBeLessThanOrEqual(8);
        const width = (from: number, to: number): number =>
            Math.max(
                ...dotsOf(pine(20))
                    .filter(({ at }) => at[1] > from && at[1] < to)
                    .map(({ at }) => Math.abs(at[0] - 5)),
            );
        expect(width(2, 4)).toBeGreaterThan(width(6, 8) * 1.5);
    });

    it('is dimmer further away, and has fewer dots on a small page', () => {
        const light = (z: number): number =>
            mean(dotsOf(pine(z)).map(({ bright }) => bright));
        expect(light(29.9) / light(30)).toBeCloseTo(1.1 / 0.8);
        expect(light(35.9) / light(36)).toBeCloseTo(0.8 / 0.6);
        expect(dotsOf(pine(20, 0.4)).length).toBeLessThan(
            dotsOf(pine(20)).length / 2,
        );
    });

    it('keeps the picture settled', () => {
        expect(
            [pine(20), pine(30, 0.7), pine(36, 0.4)].map(printOf),
        ).toMatchSnapshot();
    });
});

describe('drawPoplar and drawBare', () => {
    const poplar = drawn((pen) => {
        drawPoplar(pen, [5, 20, 10], 1);
    });
    const bare = drawn((pen) => {
        drawBare(pen, [5, 20, 10], 1);
    });

    it('grows a spindle, and a fan', () => {
        const width = (picture: typeof bare): number => {
            const [left = 0, right = 0] = reach(picture, 0);
            return right - left;
        };
        expect(width(poplar)).toBeLessThan(4);
        expect(width(bare)).toBeGreaterThan(6);
        expect(reach(bare, 1)[0]).toBeGreaterThan(3);
        // The branches are lines, and the twigs loose dots.
        expect(linesOf(poplar)).toHaveLength(1);
        expect(linesOf(bare).length).toBeGreaterThan(10);
    });

    it('keeps the picture settled', () => {
        expect([poplar, bare].map(printOf)).toMatchSnapshot();
    });
});

describe('drawIvy', () => {
    const ivy = (density = 1): ReturnType<Pen['picture']> =>
        drawn((pen) => {
            drawIvy(
                pen,
                {
                    foot: [5, 8],
                    stems: [
                        [4, 9],
                        [6, 10],
                        [8, 7],
                    ],
                },
                { light: 1, color: 'red', leaf: 'leaf' },
            );
        }, density);

    it('wraps the stems in leaves, up to two thirds', () => {
        const leaves = dotsOf(ivy()).filter(({ ink }) => ink[1] === 0.5);
        expect(leaves).toHaveLength(3 * 9 * 80);
        expect(Math.max(...leaves.map(({ at }) => at[1]))).toBeLessThan(6.7);
        expect(Math.min(...leaves.map(({ at }) => at[1]))).toBeLessThan(0);
        expect(linesOf(ivy()).every(({ ink }) => ink[1] === 1)).toBe(true);
    });

    it('keeps the picture settled', () => {
        expect([ivy(), ivy(0.4)].map(printOf)).toMatchSnapshot();
    });
});

describe('drawHedge', () => {
    it('fills a bank between its two ends', () => {
        const hedge = drawn((pen) => {
            drawHedge(pen, { from: [0, 2], to: [4, 3], height: 1, light: 1 });
        });
        expect(dotsOf(hedge)).toHaveLength(2400);
        for (const {
            at: [x, y, z],
        } of dotsOf(hedge)) {
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThanOrEqual(4);
            expect(y).toBeGreaterThanOrEqual(-0.5);
            expect(y).toBeLessThanOrEqual(1);
            expect(z).toBeGreaterThan(1.4);
            expect(z).toBeLessThan(2.96);
        }
        expect(
            hullOf(hedge)
                .map(({ at }) => at[1])
                .slice(0, 3),
        ).toEqual([-0.5, -0.5, Math.fround(0.82)]);
        expect(printOf(hedge)).toMatchSnapshot();
    });
});
