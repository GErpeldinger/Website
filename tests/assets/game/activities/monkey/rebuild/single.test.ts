import { describe, expect, it } from 'vitest';
import type { ShowNumber } from '../../../../../../assets/game/activities/monkey/rebuild/show_number';
import {
    carryOne,
    throwOne,
} from '../../../../../../assets/game/activities/monkey/rebuild/single';
import { acting, knowing, play } from '../acting';
import { piece } from '../stage';

const context = knowing({ monkeyX: 400, zeroGravity: false });
const far = piece(1, 1000, { homeX: 100, light: true });
const farNearer = piece(2, 700, { homeX: 100, light: true });
const near = piece(3, 550, { homeX: 700, light: true });
const heavy = piece(4, 410, { homeX: 1000 });

// The pieces it would try, how well it fits, and its first two requests.
const offered = (
    number: ShowNumber,
    ...pieces: ReturnType<typeof piece>[]
): unknown[] => {
    const offer = number(pieces, context);
    return offer
        ? [
              offer.pieces.map(({ id }) => id),
              offer.fit,
              ...play(offer.run(acting(context))).asked.slice(0, 2),
          ]
        : [];
};

describe('throwing one piece', () => {
    it('is for the nearest that can fly home from where it lies', () => {
        expect(offered(throwOne, heavy, near, far, farNearer)).toEqual([
            [2],
            0.5,
            { type: 'carry', piece: 2, pace: 'run' },
            { type: 'face', direction: 'left' },
        ]);
    });

    it('is nothing when none can', () => {
        expect(offered(throwOne, heavy, near)).toEqual([]);
    });
});

describe('carrying one piece', () => {
    it('is for the nearest of the others, there and back', () => {
        expect(offered(carryOne, far, farNearer, near)).toEqual([
            [3],
            // 150 px to it, and as much to its home.
            0.5,
            { type: 'carry', piece: 3, pace: 'run' },
            // He could throw it by now: he took it from where he stood.
            { type: 'face', direction: 'right' },
        ]);
        expect(offered(carryOne, near, heavy).slice(0, 1)).toEqual([[4]]);
    });

    it('leaves a light one for last: a number may still take it with others', () => {
        const link = piece(5, 900, { homeX: 900 });

        expect(offered(carryOne, near, link).slice(0, 1)).toEqual([[5]]);
        expect(offered(carryOne, near, link, heavy).slice(0, 1)).toEqual([[4]]);
    });

    it('is nothing when he can throw them all', () => {
        expect(offered(carryOne, far, farNearer)).toEqual([]);
    });
});
