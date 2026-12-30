import { describe, expect, it } from 'vitest';
import {
    sitAWhile,
    sitThere,
} from '../../../../../../assets/game/activities/monkey/rest/seat';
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

describe('sitting there for a while', () => {
    const up = { now: 0, seats: [3], monkeyX: 480, onFloor: false };
    const DOWN = {
        type: 'go',
        to: { x: 480 },
        pace: 'walk',
        wary: true,
    };

    it('ends with him getting down by himself', () => {
        const { next } = answering(sitAWhile, { ...up });
        expect(next()).toEqual(SITS);
        expect(next({ now: 60_000 })).toEqual(DOWN);
        expect(next()).toBe('end');
    });

    it('has him get down too when his seat went from under him', () => {
        for (const over of [{ seats: [] }, { seats: [], free: true }]) {
            const { next } = answering(sitAWhile, { ...up });
            next();
            expect(next(over)).toEqual(DOWN);
        }
    });

    it('leaves him where the visitor takes him, on the road, or where nobody knows', () => {
        for (const over of [
            { seats: [], free: false },
            { seats: [], onFloor: true },
            { seats: [], onFloor: undefined },
            { monkeyX: undefined, now: 60_000 },
        ]) {
            const { next } = answering(sitAWhile, { ...up });
            next();
            expect(next(over)).toBe('end');
        }
    });
});
