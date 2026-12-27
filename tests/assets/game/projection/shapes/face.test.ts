import { describe, expect, it } from 'vitest';
import type { Material } from '../../../../../assets/game/projection/materials';
import type {
    Face,
    Rectangle,
} from '../../../../../assets/game/projection/scene';
import { drawFace } from '../../../../../assets/game/projection/shapes/face';
import type { Polygon } from '../../../../../assets/game/projection/vector';
import { dotsOf, hullOf, linesOf, penOf, printOf } from '../picture';

const square: Polygon = [
    [0, 0, 6],
    [2, 0, 6],
    [2, 2, 6],
    [0, 2, 6],
];
const drawn = (
    material: Material,
    face: Partial<Face> = {},
    density = 1,
): ReturnType<ReturnType<typeof penOf>['picture']> => {
    const pen = penOf(density);
    drawFace(pen, { corners: square, material, ...face });
    return pen.picture();
};

describe('drawFace', () => {
    it('covers the surface, and brings forward the glow of what is behind it', () => {
        const wall = hullOf(drawn('render'));
        expect(wall).toHaveLength(6);
        expect(wall[0]).toMatchObject({ at: [0, 0, 6] });
        expect(wall[0]?.glow).toBeCloseTo(0.096);
        expect(hullOf(drawn('render', { tone: 0.5 }))[0]?.glow).toBeCloseTo(
            0.048,
        );
        expect(hullOf(drawn('door'))[0]?.at[2]).toBeCloseTo(5.88);
        // Below 0: it lights up at night.
        expect(hullOf(drawn('glass'))[0]?.glow).toBeCloseTo(-0.0235);
    });

    it('spreads the dots over all of it, and none out of it', () => {
        const slanted: Polygon = [
            [0, 0, 6],
            [2, 0, 6],
            [3, 2, 6],
            [-1, 1, 6],
        ];
        const dots = dotsOf(drawn('shade', { corners: slanted }));
        for (const {
            at: [x, y, z],
        } of dots) {
            expect(z).toBeCloseTo(6);
            expect(y).toBeGreaterThanOrEqual(0);
            expect(y).toBeGreaterThanOrEqual(2 * x - 4 - 1e-5);
            expect(y).toBeGreaterThanOrEqual(-x - 1e-5);
            expect(y).toBeLessThanOrEqual(1.25 + x / 4 + 1e-5);
        }
        expect(Math.min(...dots.map(({ at }) => at[0]))).toBeLessThan(-0.8);
        expect(Math.max(...dots.map(({ at }) => at[0]))).toBeGreaterThan(2.7);
        expect(Math.max(...dots.map(({ at }) => at[1]))).toBeGreaterThan(1.8);
    });

    it('leaves the holes empty', () => {
        const hole: Rectangle = [0.51, 0.51, 1.51, 1.01];
        const inHole = ({ dots }: { dots: Float32Array }): number =>
            dotsOf({
                dots,
                lines: new Float32Array(),
                hull: new Float32Array(),
            }).filter(
                ({ at: [x, y] }) =>
                    x > 0.51 && x < 1.51 && y > 0.51 && y < 1.01,
            ).length;
        const whole = drawn('fascia');
        const cut = drawn('fascia', { holes: [[5, 5, 6, 6], hole] });
        expect(inHole(whole)).toBeGreaterThan(50);
        expect(inHole(cut)).toBe(0);
        expect(dotsOf(whole).length - dotsOf(cut).length).toBe(inHole(whole));
    });

    it('takes a finer screen up close, and a wider one on a small page', () => {
        const count = (z: number, density = 1): number =>
            dotsOf(
                drawn(
                    'fascia',
                    {
                        corners: square.map(([x, y]) => [
                            x,
                            y,
                            z,
                        ]) as unknown as Polygon,
                    },
                    density,
                ),
            ).length;
        // The eye is at -10: 16 m from it, 8 m, then too close for any finer.
        const [far, near, close, closer] = [6, -2, -5.2, -9].map((z) =>
            count(z),
        );
        expect((near ?? 0) / (far ?? 0)).toBeCloseTo(4, 0);
        expect(close).toBe(closer);
        expect(count(100)).toBe(far);
        expect(count(6, 0.5) / count(6)).toBeCloseTo(0.5, 1);
    });

    it('mixes the blue of plaster with a hint of its color, evenly', () => {
        const dots = dotsOf(drawn('render'));
        const hints = dots.filter(({ ink }) => ink[1] === -1);
        expect(hints.length / dots.length).toBeCloseTo(0.5, 1);
        // No line of dots across, that would show as a stripe: the heights are all different.
        const heights = new Set(dots.map(({ at }) => at[1].toFixed(4)));
        expect(heights.size).toBeGreaterThan(dots.length * 0.7);
        expect(dotsOf(drawn('shade')).every(({ ink }) => ink[1] === 0)).toBe(
            true,
        );
    });

    it('lights the dots of a window in warm light', () => {
        expect(dotsOf(drawn('lamp'))[0]?.heat).toBeCloseTo(4.96);
        expect(dotsOf(drawn('fascia'))[0]?.heat).toBeCloseTo(0.856);
        expect(dotsOf(drawn('fascia', { tone: 2 }))[0]?.heat).toBe(1);
    });

    it('draws a roof tile by tile, and no dot', () => {
        const roof = drawn('tile');
        expect(dotsOf(roof)).toEqual([]);
        for (const { from, to } of linesOf(roof)) {
            for (const [x, y] of [from, to]) {
                expect(x).toBeGreaterThanOrEqual(0);
                expect(x).toBeLessThanOrEqual(2);
                expect(y).toBeLessThanOrEqual(2.1);
            }
        }
    });

    it.each<[Material, Partial<Face>]>([
        ['render', { tone: 1.35, holes: [[0.5, 0.2, 1, 1.5]] }],
        [
            'shade',
            {
                corners: [
                    [0, 0, 6],
                    [2, 0, 7],
                    [3, 2, 7],
                    [-1, 1, 6],
                ],
            },
        ],
        [
            'tile',
            {
                corners: [
                    [0, 0, 6],
                    [3, 0, 6],
                    [2, 1.5, 7],
                    [-1, 1.5, 7],
                ],
            },
        ],
        ['curtain', {}],
        ['door', {}],
        ['none', {}],
    ])('keeps the picture settled for %s', (material, face) => {
        expect(printOf(drawn(material, face))).toMatchSnapshot();
    });
});
