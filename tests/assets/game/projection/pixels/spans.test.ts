import { expect, it } from 'vitest';
import {
    fill,
    type Corner,
} from '../../../../../assets/game/projection/pixels/spans';

const rowsOf = (...corners: Corner[]): number[][] => {
    const rows: number[][] = [];
    fill(corners, { wide: 10, high: 8 }, (...row) => {
        rows.push(row);
    });
    return rows;
};

it('takes the pixels whose middle is in the shape, row by row', () => {
    expect(rowsOf([2, 1], [5, 1], [5, 3], [2, 3])).toEqual([
        [1, 2, 5],
        [2, 2, 5],
    ]);
    expect(rowsOf([2.4, 1.4], [5.6, 1.4], [5.6, 2.6], [2.4, 2.6])).toEqual([
        [1, 2, 6],
        [2, 2, 6],
    ]);
    expect(rowsOf([2.6, 1.6], [5.4, 1.6], [5.4, 2.4], [2.6, 2.4])).toEqual([]);
});

it('follows slanted edges, whichever way the corners go', () => {
    const triangle: Corner[] = [
        [1, 0],
        [7, 0],
        [1, 6],
    ];
    const rows = [
        [0, 1, 6],
        [1, 1, 5],
        [2, 1, 4],
        [3, 1, 3],
        [4, 1, 2],
    ];
    expect(rowsOf(...triangle)).toEqual(rows);
    expect(rowsOf(...triangle.toReversed())).toEqual(rows);
});

it('gives each pixel to one of two shapes that share an edge', () => {
    const seen = new Map<string, number>();
    const corners: [Corner, Corner, Corner, Corner] = [
        [0.5, 0.5],
        [8.5, 0.5],
        [8.5, 7.5],
        [0.5, 7.5],
    ];
    const [a, b, c, d] = corners;
    for (const shape of [
        [a, b, c],
        [a, c, d],
    ]) {
        for (const [y = 0, left = 0, right = 0] of rowsOf(...shape)) {
            for (let x = left; x < right; x += 1) {
                const key = `${String(x)} ${String(y)}`;
                seen.set(key, (seen.get(key) ?? 0) + 1);
            }
        }
    }
    expect(seen.size).toBe(8 * 7);
    expect([...seen.values()].every((times) => times === 1)).toBe(true);
});

it('keeps to the plate', () => {
    expect(rowsOf([-5, -5], [20, -5], [20, 20], [-5, 20])).toEqual(
        Array.from({ length: 8 }, (_, y) => [y, 0, 10]),
    );
    expect(rowsOf([12, 1], [15, 1], [15, 3])).toEqual([]);
    expect(rowsOf([-5, 1], [-2, 1], [-2, 3])).toEqual([]);
});

it('takes nothing for a line without width', () => {
    expect(rowsOf([1, 1], [5, 5], [1, 1])).toEqual([]);
});
