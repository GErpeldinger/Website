import { expect, it } from 'vitest';
import {
    away,
    byDistance,
    closeness,
    nearest,
} from '../../../../../../assets/game/activities/monkey/rebuild/near';
import type { Context } from '../../../../../../assets/game/brain/behaviour';
import { pieces } from '../stage';

const at = (monkeyX?: number): Context => ({
    actor: 'monkey',
    now: 0,
    ...(monkeyX === undefined ? {} : { monkeyX }),
});

it('measures from where he stands, on either side, or from the origin', () => {
    const [left, right] = pieces(100, 700);

    expect(left && away(left, at(400))).toBe(300);
    expect(right && away(right, at(400))).toBe(300);
    expect(right && away(right, at())).toBe(700);
});

it('puts the nearest first, and leaves two at the same distance in their order', () => {
    const ids = (monkeyX: number): number[] =>
        byDistance(pieces(900, 100, 450, 700), at(monkeyX)).map(({ id }) => id);

    expect(ids(400)).toEqual([2, 1, 3, 0]);
    expect(ids(800)).toEqual([0, 3, 2, 1]);
});

it('finds the nearest, the first of two at the same distance, and none among none', () => {
    expect(nearest(pieces(100, 450, 700), at(400))?.id).toBe(1);
    expect(nearest(pieces(900, 700, 100), at(400))?.id).toBe(1);
    expect(nearest([], at(400))).toBeUndefined();
});

it('likes a short trip better: half as much at 300 px', () => {
    expect(closeness(0)).toBe(1);
    expect(closeness(300)).toBe(0.5);
    expect(closeness(900)).toBe(0.25);
});
