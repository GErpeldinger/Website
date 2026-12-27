import { expect, it } from 'vitest';
import {
    sweep,
    type Sweep,
    type SweepSize,
} from '../../../../../../assets/game/activities/monkey/rebuild/sweep';
import { knowing } from '../acting';
import { pieces } from '../stage';

const size: SweepSize = { least: 2, most: 3, reach: 300 };
const from500 = (...xs: number[]): Sweep | undefined =>
    sweep(pieces(...xs), knowing({ monkeyX: 500 }), size);
// The ids he would run past.
const order = (...xs: number[]): number[] | undefined =>
    from500(...xs)?.pieces.map(({ id }) => id);

it('takes the nearest first, no more than he can, going one way', () => {
    expect(order(800, 650, 700, 600)).toEqual([3, 1, 2]);
    expect(order(200, 350, 300, 400)).toEqual([3, 1, 2]);
});

it('fits better the more they are and the closer the last one is', () => {
    expect(from500(600, 650, 700)?.fit).toBeCloseTo(0.6);
    expect(from500(400, 350, 300)?.fit).toBeCloseTo(0.6);
    expect(from500(500, 800)?.fit).toBeCloseTo((2 / 3) * 0.5);
});

it('is nothing when too few lie within reach on either side', () => {
    expect(from500(400, 600, 801, 199)).toBeUndefined();
    expect(from500()).toBeUndefined();
    expect(order(500, 800)).toEqual([0, 1]);
    // The one at his feet is on his right.
    expect(order(500, 490)).toBeUndefined();
});

it('goes the way that suits him better, and to the right when both do as well', () => {
    expect(order(400, 350, 650, 700)).toEqual([0, 1]);
    expect(order(300, 350, 600, 650)).toEqual([2, 3]);
    expect(order(400, 390, 610, 620, 630)).toEqual([2, 3, 4]);
    expect(order(400, 350, 600, 650)).toEqual([2, 3]);
});

it('measures from the origin when it is not told where he stands', () => {
    const swept = sweep(pieces(-10, 5, 9), knowing(), size);

    expect(swept?.pieces.map(({ id }) => id)).toEqual([1, 2]);
});
