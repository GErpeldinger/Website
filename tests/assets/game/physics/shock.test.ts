import { describe, expect, it } from 'vitest';
import { shockOf } from '../../../../assets/game/physics/shock';

describe('shockOf', () => {
    it('breaks over 17.5 px per step, and only bumps at it', () => {
        expect(shockOf({ x: 17.5, y: 0 })).toBe('bump');
        expect(shockOf({ x: 17.51, y: 0 })).toBe('break');
    });

    it('is felt from 4 px per step: a walk, or a piece at rest on another, does nothing', () => {
        expect(shockOf({ x: 3.99, y: 0 })).toBe('none');
        expect(shockOf({ x: 4, y: 0 })).toBe('bump');
        expect(shockOf({ x: 0, y: 0 })).toBe('none');
    });

    it('is the speed, whatever the way', () => {
        expect(shockOf({ x: 0, y: -18 })).toBe('break');
        // 13 on each axis: 18.4.
        expect(shockOf({ x: -13, y: 13 })).toBe('break');
        expect(shockOf({ x: -3, y: -3 })).toBe('bump');
    });
});
