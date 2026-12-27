import { describe, expect, it } from 'vitest';
import { superAllowed } from '../../../../../../assets/game/activities/monkey/super/allowed';
import { knowing } from '../acting';

const able = { reducedMotion: false, deviceTier: 'full' } as const;

describe('whether he may turn super-monkey', () => {
    it('may with motion and on a full device only', () => {
        expect(superAllowed(knowing(able))).toBe(true);
        expect(superAllowed(knowing({ ...able, reducedMotion: true }))).toBe(
            false,
        );
        expect(superAllowed(knowing({ ...able, deviceTier: 'lite' }))).toBe(
            false,
        );
    });

    it('may not when the game does not say', () => {
        expect(superAllowed(knowing())).toBe(false);
        expect(superAllowed(knowing({ deviceTier: 'full' }))).toBe(false);
        expect(superAllowed(knowing({ reducedMotion: false }))).toBe(false);
    });
});
