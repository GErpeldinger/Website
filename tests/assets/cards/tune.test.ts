import { describe, expect, it } from 'vitest';
import { pressed, Tune } from '../../../assets/cards/tune';

describe('the tune he knows', () => {
    it('is a push, then a pull to the left, to the right and with both arms, a push after each', () => {
        const tune = new Tune();
        const moves = [];
        for (let beat = 0; beat < 7; beat++) {
            moves.push(tune.card);
            tune.advance(620);
        }

        expect(moves).toEqual([
            undefined,
            0,
            undefined,
            2,
            undefined,
            1,
            undefined,
        ]);
    });

    it('changes on the beat', () => {
        const tune = new Tune();
        tune.advance(600);
        tune.advance(19);
        expect(tune.card).toBeUndefined();
        tune.advance(1);
        expect(tune.card).toBe(0);
    });
});

describe('how much the cards are pressed together', () => {
    it('grows as he pushes, up to a point', () => {
        expect(pressed(0, true, 0)).toBe(0);
        expect(pressed(0, true, 120)).toBeCloseTo(1.2 * (1 - 1 / Math.E));
        expect(pressed(0, true, 5000)).toBeCloseTo(1.2);
    });

    it('goes as he pulls, and faster once he lets go', () => {
        expect(pressed(1.2, false, 120)).toBeCloseTo(1.2 / Math.E);
        expect(pressed(1.2, undefined, 90)).toBeCloseTo(1.2 / Math.E);
    });
});
