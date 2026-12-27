import { describe, expect, it } from 'vitest';
import {
    SURE_AFTER,
    Tries,
} from '../../../../../../assets/game/activities/monkey/rebuild/tries';
import type { Context } from '../../../../../../assets/game/brain/behaviour';
import { piece } from '../stage';

const context = (fields: Partial<Context>): Context => ({
    actor: 'monkey',
    now: 0,
    ...fields,
});
const times = (count: number, ids: number[], tries: Tries): void => {
    for (let i = 0; i < count; i++) {
        tries.add(ids);
    }
};

describe('the tries at each piece', () => {
    it('are counted one by one', () => {
        const tries = new Tries();
        tries.add([1, 2]);
        tries.add([2]);

        expect([0, 1, 2].map((id) => tries.of(id))).toEqual([0, 1, 2]);
    });

    it('put the pieces tried least first, and leave out those tried six times', () => {
        const tries = new Tries();
        const pieces = [piece(1, 10), piece(2, 20), piece(3, 30)];
        const ids = (): number[] => tries.least(pieces).map(({ id }) => id);
        expect(ids()).toEqual([1, 2, 3]);

        tries.add([1, 3]);
        expect(ids()).toEqual([2]);
        times(5, [1, 2, 3], tries);
        expect(ids()).toEqual([2]);
        tries.add([2]);
        expect(ids()).toEqual([]);
        expect(tries.least([])).toEqual([]);
    });

    it('make a piece sure to go before he gives up on it', () => {
        expect(SURE_AFTER).toBe(3);
    });
});

describe('a piece that got home', () => {
    it('starts afresh, not one still about, in the air or in his hands', () => {
        const tries = new Tries();
        tries.add([1, 2, 3, 4]);

        tries.forgetHome(
            context({
                loosePieces: [piece(1, 10)],
                flyingPieces: [2],
                carrying: [4],
            }),
        );
        expect([1, 2, 3, 4].map((id) => tries.of(id))).toEqual([1, 1, 0, 1]);
        tries.forgetHome(context({}));
        expect([1, 2].map((id) => tries.of(id))).toEqual([0, 0]);
    });

    it('is not known to be while the visitor has one in hand', () => {
        const tries = new Tries();
        tries.add([1]);

        tries.forgetHome(context({ pieceHeld: true }));
        expect(tries.of(1)).toBe(1);
        tries.forgetHome(context({ pieceHeld: false }));
        expect(tries.of(1)).toBe(0);
    });
});
