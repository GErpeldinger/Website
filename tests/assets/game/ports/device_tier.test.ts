import { expect, it } from 'vitest';
import { deviceTier } from '../../../../assets/game/ports/device_tier';

it('gives the tier the game runs at', () => {
    expect(deviceTier('lite')()).toStrictEqual({ deviceTier: 'lite' });
    expect(deviceTier('full')()).toStrictEqual({ deviceTier: 'full' });
});
