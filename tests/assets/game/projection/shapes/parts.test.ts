import { describe, expect, it } from 'vitest';
import {
    drawBox,
    drawGrille,
    drawPipe,
    drawRake,
    drawRing,
} from '../../../../../assets/game/projection/shapes/parts';
import type { Box } from '../../../../../assets/game/projection/scene';
import { dotsOf, hullOf, linesOf, penOf, printOf } from '../picture';

describe('drawBox', () => {
    const drawn = (
        corners: Box,
        role: 'edge' | 'detail' = 'edge',
    ): ReturnType<ReturnType<typeof penOf>['picture']> => {
        const pen = penOf();
        drawBox(pen, { corners, role, material: 'none' });
        return pen.picture();
    };
    // The lines that go away from the eye, or are at the back.
    const back = (corners: Box): number[][] =>
        linesOf(drawn(corners))
            .filter(({ from, to }) => from[2] === 1 && to[2] === 1)
            .flatMap(({ from, to }) => [[...from], [...to]]);

    it('shows only the front of a flat one', () => {
        const flat = drawn([0, 0, 0, 1, 1, 1], 'detail');
        expect(linesOf(flat)).toHaveLength(4);
        expect(hullOf(flat)).toHaveLength(6);
    });

    it('shows the side and the top or the bottom that the eye sees', () => {
        // The eye is at x 2 and y 1. On its left and under it: the right side, and the top.
        expect(back([0, 0, 0, 1, 0.5, 1])).toEqual([
            [1, 0, 1],
            [1, 0.5, 1],
            [0, 0.5, 1],
            [1, 0.5, 1],
        ]);
        // On its right and above it: the left side, and the bottom.
        expect(back([3, 2, 0, 4, 3, 1])).toEqual([
            [3, 2, 1],
            [3, 3, 1],
            [3, 2, 1],
            [4, 2, 1],
        ]);
        expect(hullOf(drawn([0, 0, 0, 1, 0.5, 1]))).toHaveLength(12);
    });
});

describe('drawRake', () => {
    it('steps the tiles from one end to the other', () => {
        const pen = penOf();
        drawRake(pen, {
            from: [0, 2, 0],
            to: [4, 3, 2],
            count: 4,
            height: 0.5,
        });
        const picture = pen.picture();
        // Three lines a tile, and one under them all.
        expect(linesOf(picture)).toHaveLength(13);
        expect(linesOf(picture)[0]?.from[1]).toBeCloseTo(2.56);
        expect(linesOf(picture)[0]?.to[1]).toBeCloseTo(2.66);
        expect(linesOf(picture)[12]).toMatchObject({
            from: [0, 2, 0],
            to: [4, 3, 2],
        });
        expect(dotsOf(picture).length).toBeGreaterThan(0);
        expect(printOf(picture)).toMatchSnapshot();
    });

    it('leaves a thin one without a dot', () => {
        const count = (height: number): number => {
            const pen = penOf();
            drawRake(pen, { from: [0, 2, 0], to: [4, 3, 0], count: 2, height });
            return dotsOf(pen.picture()).length;
        };
        expect(count(0.1)).toBe(0);
        expect(count(0.11)).toBeGreaterThan(0);
    });
});

describe('drawRing', () => {
    it('closes a circle', () => {
        const pen = penOf();
        drawRing(pen, { center: [1, 2, 3], radius: 0.5, role: 'edge' });
        const lines = linesOf(pen.picture());
        expect(lines).toHaveLength(14);
        for (const {
            from: [x, y, z],
        } of lines) {
            expect(Math.hypot(x - 1, y - 2)).toBeCloseTo(0.5);
            expect(z).toBe(3);
        }
        expect(lines[13]?.to[0]).toBeCloseTo(1.5);
        expect(lines[13]?.to[1]).toBeCloseTo(2);
        // Counterclockwise, a quarter of the way up by the fourth.
        expect(lines[3]?.to[1]).toBeGreaterThan(2.4);
    });
});

describe('drawPipe', () => {
    it('draws its two sides and hides what is behind', () => {
        const pen = penOf();
        drawPipe(pen, {
            points: [
                [0, 2, 0],
                [1, 1, 0],
                [1, 0, 0],
            ],
            radius: 0.25,
        });
        const picture = pen.picture();
        expect(linesOf(picture).map(({ from }) => from)).toEqual([
            [-0.25, 2, 0],
            [0.75, 1, 0],
            [0.25, 2, 0],
            [1.25, 1, 0],
        ]);
        expect(linesOf(picture)[0]?.bright).toBeCloseTo(0.814);
        expect(hullOf(picture).map(({ at }) => at)).toEqual([
            [-0.25, 2, 0],
            [0.25, 2, 0],
            [1.25, 1, 0],
            [-0.25, 2, 0],
            [1.25, 1, 0],
            [0.75, 1, 0],
            [0.75, 1, 0],
            [1.25, 1, 0],
            [1.25, 0, 0],
            [0.75, 1, 0],
            [1.25, 0, 0],
            [0.75, 0, 0],
        ]);
    });
});

describe('drawGrille', () => {
    it('runs across its middle, with its ends in line', () => {
        const pen = penOf();
        drawGrille(pen, {
            rows: [
                [0, 0.4],
                [0.1, 0.3],
            ],
            at: [1, 2, 3],
        });
        const lines = linesOf(pen.picture());
        const reach = (row: number): number[] =>
            lines
                .filter(({ from }) => Math.abs(from[1] - 2 - row) < 0.01)
                .flatMap(({ from, to }) => [from[0] - 1, to[0] - 1])
                .map(Math.abs);
        expect(Math.min(...reach(0))).toBeCloseTo(0.008);
        expect(Math.min(...reach(0.1))).toBeCloseTo(0.022);
        expect(Math.max(...reach(0))).toBeLessThanOrEqual(0.4 + 1e-6);
        expect(Math.max(...reach(0.1))).toBeLessThanOrEqual(0.3 + 1e-6);
        expect(printOf(pen.picture())).toMatchSnapshot();
    });
});
