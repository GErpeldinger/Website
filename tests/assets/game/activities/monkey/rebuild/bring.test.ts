import { describe, expect, it } from 'vitest';
import {
    bring,
    deliver,
} from '../../../../../../assets/game/activities/monkey/rebuild/bring';
import { acting, play } from '../acting';
import { piece } from '../stage';

// He stands 400 px from the letter's home.
const letter = piece(3, 90, { homeX: 500, light: true });
const act = acting({ monkeyX: 100 });
const carry = { type: 'carry', piece: 3, pace: 'run' };
const place = { type: 'place', piece: 3, pace: 'run' };

describe('bringing a piece home', () => {
    it('throws it from where he took it, when he may', () => {
        expect(play(bring(act, letter, 'run', true))).toEqual({
            asked: [
                carry,
                { type: 'face', direction: 'right' },
                { type: 'send', pieces: [3], path: 'disc', gap: 0 },
                { type: 'wait', ms: 100 },
            ],
            end: 1,
        });
    });

    it('carries it all the way when he may not', () => {
        expect(play(bring(act, letter, 'run', false))).toEqual({
            asked: [carry, place],
            end: 1,
        });
    });

    it('stops at a piece he could not take', () => {
        expect(play(bring(act, letter, 'run', true), 'failed')).toEqual({
            asked: [carry],
            end: 0,
        });
    });
});

describe('delivering what he holds', () => {
    it('walks a piece he knows nothing of home, at the pace asked', () => {
        expect(play(deliver(act, 3, 'walk'))).toEqual({
            asked: [{ ...place, pace: 'walk' }],
            end: 1,
        });
    });

    it('lets fall one he could neither place nor throw', () => {
        expect(play(deliver(act, 3, 'run'), 'failed')).toEqual({
            asked: [place, { type: 'drop' }],
            end: 0,
        });
        const thrown = play(deliver(act, 3, 'run', letter), 'done', 'failed');
        expect(thrown.asked.at(-1)).toEqual({ type: 'drop' });
        expect(thrown.end).toBe(0);
    });
});
