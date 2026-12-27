import { describe, expect, it } from 'vitest';
import {
    add,
    between,
    clamp,
    closed,
    dot,
    lerp,
    mix,
    scale,
    segments,
    steps,
    subtract,
    unit,
} from '../../../../assets/game/projection/vector';

describe('vector', () => {
    it('adds, subtracts, scales and multiplies points', () => {
        expect(add([1, 2, 3], [10, 20, 30])).toEqual([11, 22, 33]);
        expect(subtract([10, 20, 30], [1, 2, 3])).toEqual([9, 18, 27]);
        expect(scale([1, 2, 3], 2)).toEqual([2, 4, 6]);
        expect(dot([1, 2, 3], [4, 5, 6])).toBe(32);
        expect(unit([0, 3, 4])).toEqual([0, 0.6000000000000001, 0.8]);
    });

    it('goes from one value or point to another', () => {
        expect(lerp(10, 20, 0.25)).toBe(12.5);
        expect(mix([0, 10, 20], [10, 30, 60], 0.5)).toEqual([5, 20, 40]);
    });

    it('keeps a value in its limits', () => {
        expect([-1, 0.5, 2].map((value) => clamp(value, 0, 1))).toEqual([
            0, 0.5, 1,
        ]);
    });

    it('leaves the limits out of what is between them', () => {
        expect([1, 1.5, 2].map((value) => between(value, 1, 2))).toEqual([
            false,
            true,
            false,
        ]);
    });

    it('steps from one number, short of another', () => {
        expect([...steps(1, 3, 0.5)]).toEqual([1, 1.5, 2, 2.5]);
        expect([...steps(3, 3, 1)]).toEqual([]);
    });

    it('closes a path', () => {
        expect(closed(['a', 'b', 'c'])).toEqual(['a', 'b', 'c', 'a']);
    });

    it('cuts a path into its segments', () => {
        expect(segments(['a', 'b', 'c'])).toEqual([
            ['a', 'b'],
            ['b', 'c'],
        ]);
        expect(segments(['a'])).toEqual([]);
    });
});
