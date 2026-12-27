import { expect, it } from 'vitest';
import { dice } from '../../../../../../assets/game/activities/monkey/rebuild/dice';

const rolls = (key: string, count: number): number[] => {
    const roll = dice(key);
    return Array.from({ length: count }, roll);
};

it('gives the same draws for the same key, whenever it is asked', () => {
    expect(rolls('42/7', 3)).toEqual(rolls('42/7', 3));
    // Pinned: another generator would change every programme that was ever replayed.
    expect(rolls('42/7', 4).map((roll) => roll.toFixed(6))).toEqual([
        '0.087508',
        '0.085787',
        '0.716444',
        '0.847170',
    ]);
});

it('gives others for a key that differs by one character', () => {
    expect(rolls('42/7', 1)).not.toEqual(rolls('42/8', 1));
    expect(rolls('ab', 1)).not.toEqual(rolls('ba', 1));
});

it('spreads them evenly from 0 to 1', () => {
    const drawn = rolls('even', 4000);

    for (const quarter of [0, 1, 2, 3]) {
        const count = drawn.filter(
            (roll) => Math.floor(roll * 4) === quarter,
        ).length;
        expect(count).toBeGreaterThan(900);
        expect(count).toBeLessThan(1100);
    }
    expect(Math.min(...drawn)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...drawn)).toBeLessThan(1);
});
