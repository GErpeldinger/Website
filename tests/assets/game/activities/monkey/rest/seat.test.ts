import { describe, expect, it } from 'vitest';
import { sitThere } from '../../../../../../assets/game/activities/monkey/rest/seat';
import { answering } from '../acting';

const SITS = { type: 'pose', pose: 'perch', ms: 1000 };

describe('sitting up on a piece', () => {
    it('goes on for a minute, a second at a time', () => {
        const { next } = answering(sitThere, { now: 5000, seats: [3] });
        expect(next()).toEqual(SITS);
        expect(next({ now: 64_999 })).toEqual(SITS);
        expect(next({ now: 65_000 })).toBe('end');
    });

    it('is over once he has no seat, or none is known', () => {
        const { next } = answering(sitThere, { seats: [3] });
        expect(next()).toEqual(SITS);
        expect(next({ seats: [] })).toBe('end');
        expect(answering(sitThere, {}).next()).toBe('end');
    });
});
