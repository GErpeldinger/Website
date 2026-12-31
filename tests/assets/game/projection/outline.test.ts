import { describe, expect, it } from 'vitest';
import {
    outlinesOf,
    type Seen,
} from '../../../../assets/game/projection/outline';

const at = (...points: [number, number][]): Seen[] =>
    points.map(([x, y]) => ({ x, y }));
const square = (left: number, top: number, side = 10): Seen[] =>
    at(
        [left, top],
        [left + side, top + side],
        [left + side, top],
        [left, top + side],
    );
// Without the points said twice, or in the middle of a side.
const cornersOf = (outline: Seen[]): Seen[] => {
    const points = outline.filter(({ x, y }, index) => {
        const to = outline[(index + 1) % outline.length];
        return x !== to?.x || y !== to.y;
    });
    return points.filter(({ x, y }, index) => {
        const from = points.at(index - 1) ?? { x, y };
        const to = points[(index + 1) % points.length] ?? { x, y };
        return (x - from.x) * (to.y - y) !== (y - from.y) * (to.x - x);
    });
};
const outlines = (...solids: Seen[][]): Seen[][] =>
    outlinesOf(solids).map(cornersOf);

describe('the outline of what solids hide', () => {
    it('is none for none', () => {
        expect(outlines()).toEqual([]);
        expect(outlines([])).toEqual([]);
    });

    it('is around the points of one, clockwise from its left', () => {
        expect(outlines(square(0, 0))).toEqual([
            at([0, 0], [10, 0], [10, 10], [0, 10]),
        ]);
        // The points inside it, and in the middle of its sides, say nothing.
        expect(
            outlines([...square(0, 0), ...at([5, 5], [5, 0], [0, 5], [3, 9])]),
        ).toEqual([at([0, 0], [10, 0], [10, 10], [0, 10])]);
        expect(outlines(at([0, 5], [10, 0], [20, 5], [10, 9]))).toEqual([
            at([0, 5], [10, 0], [20, 5], [10, 9]),
        ]);
    });

    it('is one for each that stands apart, from left to right', () => {
        expect(outlines(square(30, 5), square(0, 0))).toEqual([
            at([0, 0], [10, 0], [10, 10], [0, 10]),
            at([30, 5], [40, 5], [40, 15], [30, 15]),
        ]);
    });

    it('is around all of those that touch', () => {
        expect(outlines(square(0, 0), square(10, 5))).toEqual([
            at(
                [0, 0],
                [10, 0],
                [10, 5],
                [20, 5],
                [20, 15],
                [10, 15],
                [10, 10],
                [0, 10],
            ),
        ]);
        // A lid that goes over its body on both sides.
        expect(
            outlines(at([-2, 0], [12, 0], [12, 3], [-2, 3]), square(0, 3)),
        ).toEqual([
            at(
                [-2, 0],
                [12, 0],
                [12, 3],
                [10, 3],
                [10, 13],
                [0, 13],
                [0, 3],
                [-2, 3],
            ),
        ]);
    });

    it('turns where two sides cross', () => {
        const both = [
            at([0, 10], [10, 0], [20, 10]),
            at([10, 10], [20, 0], [30, 10]),
        ];
        // Four points between two stops: their ends, and where they cross.
        expect(outlinesOf(both)[0]).toHaveLength(4 * 4);
        const [outline, ...others] = outlines(...both);
        expect(others).toEqual([]);
        expect(outline).toEqual(
            at([0, 10], [10, 0], [15, 5], [20, 0], [30, 10]),
        );
    });

    it('doesn’t turn where a side would only cross another further on', () => {
        const apart = [square(0, -5), at([20, 10], [24, 0], [28, 10])];
        expect(outlinesOf(apart).map(({ length }) => length)).toEqual([4, 8]);
    });

    it('has nothing between two that overlap', () => {
        expect(outlines(square(0, 0), square(4, 2, 4))).toEqual([
            at([0, 0], [10, 0], [10, 10], [0, 10]),
        ]);
    });
});
