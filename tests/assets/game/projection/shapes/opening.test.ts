import { describe, expect, it } from 'vitest';
import type { Opening } from '../../../../../assets/game/projection/scene';
import { drawOpening } from '../../../../../assets/game/projection/shapes/opening';
import {
    between,
    type Point,
} from '../../../../../assets/game/projection/vector';
import { dotsOf, hullOf, linesOf, penOf, printOf } from '../picture';

const drawn = (
    opening: Partial<Opening>,
    density = 1,
): ReturnType<ReturnType<typeof penOf>['picture']> => {
    const pen = penOf(density);
    drawOpening(pen, {
        frame: [1, 0, 3, 2],
        z: 0,
        panes: 2,
        material: 'curtain',
        pane: 'red',
        color: 'blue',
        ...opening,
    });
    return pen.picture();
};
const inks = (picture: ReturnType<typeof drawn>, strength: number): number =>
    linesOf(picture).filter(({ ink }) => ink[1] === strength).length;

describe('drawOpening', () => {
    it('frames each pane, over glass of its own color', () => {
        const one = drawn({ panes: 1 });
        const two = drawn({ panes: 2 });
        // A frame is four lines.
        expect(linesOf(two).length - linesOf(one).length).toBe(4);
        expect(linesOf(two).every(({ ink }) => ink[1] === 0)).toBe(true);
        expect(dotsOf(two).every(({ ink }) => ink[1] === 1)).toBe(true);
    });

    // The glass of the two panes, left, bottom, right and top.
    const panes = [
        [1.07, 0.07, 1.93, 1.9],
        [2.07, 0.07, 2.93, 1.9],
    ] as const;
    const inPane = ([x, y]: Point): boolean =>
        panes.some(
            ([left, bottom, right, top]) =>
                between(x, left - 1e-6, right + 1e-6) &&
                between(y, bottom - 1e-6, top + 1e-6),
        );

    it('lets light through the panes only, not through the frame and the post', () => {
        const picture = drawn({ leaf: 'leaf' });
        const lit = hullOf(picture).filter(({ glow }) => glow < 0);
        // Two triangles a pane.
        expect(lit).toHaveLength(12);
        expect(lit.every(({ at }) => inPane(at))).toBe(true);
        for (const { at } of dotsOf(picture)) {
            expect(inPane(at)).toBe(true);
        }
    });

    it('covers the rest of the opening, solid and of its own color', () => {
        const parts = hullOf(drawn({})).filter(({ glow }) => glow > 0);
        expect(parts.every(({ ink }) => ink[0] === 255)).toBe(true);
        let area = 0;
        for (let i = 0; i < parts.length; i += 3) {
            const [a, b, c] = parts.slice(i, i + 3).map(({ at }) => at);
            if (a && b && c) {
                area +=
                    Math.abs(
                        (b[0] - a[0]) * (c[1] - a[1]) -
                            (c[0] - a[0]) * (b[1] - a[1]),
                    ) / 2;
            }
        }
        expect(area).toBeCloseTo(2 * 2 - 2 * 0.86 * 1.83);
        // One plane with the glass, a little in front of the wall.
        const depths = new Set(hullOf(drawn({})).map(({ at }) => at[2]));
        expect([...depths]).toEqual([expect.closeTo(-0.01)]);
    });

    it('prints leaves on a curtain, inside it', () => {
        const plain = drawn({});
        const print = drawn({ leaf: 'leaf' });
        expect(inks(plain, 0.5)).toBe(0);
        const leaves = linesOf(print).filter(({ ink }) => ink[1] === 0.5);
        expect(leaves.length).toBeGreaterThan(100);
        for (const { from, to } of leaves) {
            expect(inPane(from) && inPane(to)).toBe(true);
        }
        expect(inks(drawn({ leaf: 'leaf' }, 0.5), 0.5)).toBeLessThan(
            leaves.length,
        );
        expect(inks(drawn({ leaf: 'leaf', material: 'door' }, 0.3), 0.5)).toBe(
            inks(drawn({ leaf: 'leaf', material: 'door' }, 0.5), 0.5),
        );
    });

    it('fans the bars out from the middle of the sill, the same on both sides', () => {
        const bars = linesOf(drawn({ bars: 'red' })).filter(
            ({ ink }) => ink[1] === 1,
        );
        // A frame, then six bars a side, in five lines each.
        expect(bars).toHaveLength(4 + 60);
        const ends = bars
            .slice(4)
            .flatMap(({ from, to }) => [from, to])
            .map(([x, y]) => [Math.abs(x - 2).toFixed(4), y.toFixed(4)].join());
        expect(ends.slice(60)).toEqual(ends.slice(0, 60));
    });

    it('keeps the picture settled', () => {
        expect(
            printOf(
                drawn(
                    {
                        frame: [1, 0.5, 3.2, 2],
                        leaf: 'leaf',
                        bars: 'red',
                        z: 1,
                    },
                    0.7,
                ),
            ),
        ).toMatchSnapshot();
    });
});
