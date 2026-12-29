import { describe, expect, it } from 'vitest';
import {
    chance,
    diceOf,
    within,
} from '../../../../assets/game/projection/dice';

const rolls = (name: string, count = 5): number[] =>
    Array.from({ length: count }, diceOf(name));

describe('dice', () => {
    it('rolls the same series for a name, and another for another', () => {
        expect(rolls('wood')).toEqual(rolls('wood'));
        expect(rolls('wood')).not.toEqual(rolls('doow'));
        expect(rolls('wood', 2)).toMatchInlineSnapshot(`
          [
            0.2027629889560691,
            0.8375553846534134,
          ]
        `);
    });

    it('rolls evenly from 0 to 1', () => {
        const many = rolls('gable', 10_000);
        const mean = many.reduce((sum, roll) => sum + roll) / many.length;
        expect(Math.min(...many)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...many)).toBeLessThan(1);
        expect(mean).toBeCloseTo(0.5, 1);
    });

    it('takes a chance under the odds', () => {
        expect(
            [0.29, 0.3, 0.31].map((roll) => chance(() => roll, 0.3)),
        ).toEqual([true, false, false]);
    });

    it('draws within a range', () => {
        expect(
            [0, 0.5, 1].map((roll) =>
                within({ least: 20, most: 30 }, () => roll),
            ),
        ).toEqual([20, 25, 30]);
    });
});
