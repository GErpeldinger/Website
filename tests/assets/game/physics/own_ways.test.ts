import { expect, it } from 'vitest';
import {
    ownGoal,
    perchOnPage,
    wayOnPage,
} from '../../../../assets/game/physics/own_ways';
import type { Perch, Way } from '../../../../assets/game/physics/ways';

const at = { x: 300, y: 600 };
const his = { x: 200, y: 400 };

it('takes the place he is to go to into his own px, whatever he does there', () => {
    expect(ownGoal('rest', 1.5)).toBe('rest');
    expect(ownGoal({ stand: at }, 1.5)).toEqual({ stand: his });
    expect(ownGoal({ reach: at }, 1.5)).toEqual({ reach: his });
    expect(ownGoal({ rest: at }, 1.5)).toEqual({ rest: his });
});

it('puts his walks on the page, and leaves his other steps in his own px', () => {
    const leap = { type: 'leap', x: 200 };
    const way = { steps: [{ type: 'walk', x: 200 }, leap] } as unknown as Way;

    expect(wayOnPage(way, 1.5)).toEqual({
        steps: [{ type: 'walk', x: 300 }, leap],
    });
});

it('puts a place he can be at on the page, from end to end', () => {
    const perch = { ...his, from: 100, to: 260, far: true } as Perch;

    expect(perchOnPage(perch, 1.5)).toEqual({
        ...at,
        from: 150,
        to: 390,
        far: true,
    });
});
