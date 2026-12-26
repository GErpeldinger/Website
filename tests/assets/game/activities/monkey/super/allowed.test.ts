import { describe, expect, it } from 'vitest';
import { superAllowed } from '../../../../../../assets/game/activities/monkey/super/allowed';
import type { Context } from '../../../../../../assets/game/brain/behaviour';

const context = (over: Partial<Context> = {}): Context => ({
    actor: 'monkey',
    now: 0,
    reducedMotion: false,
    deviceTier: 'full',
    ...over,
});

describe('whether he may turn super-monkey', () => {
    it('may with motion and on a full device only', () => {
        expect(superAllowed(context())).toBe(true);
        expect(superAllowed(context({ reducedMotion: true }))).toBe(false);
        expect(superAllowed(context({ deviceTier: 'lite' }))).toBe(false);
    });

    it('may not when the game does not say', () => {
        expect(superAllowed({ actor: 'monkey', now: 0 })).toBe(false);
        expect(
            superAllowed({ actor: 'monkey', now: 0, deviceTier: 'full' }),
        ).toBe(false);
        expect(
            superAllowed({ actor: 'monkey', now: 0, reducedMotion: false }),
        ).toBe(false);
    });
});
