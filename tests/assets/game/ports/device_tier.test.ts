import { expect, it } from 'vitest';
import {
    deviceTier,
    MOST_FLYING,
} from '../../../../assets/game/ports/device_tier';

it('gives the tier the game runs at', () => {
    expect(deviceTier('lite')()).toStrictEqual({ deviceTier: 'lite' });
    expect(deviceTier('full')()).toStrictEqual({ deviceTier: 'full' });
});

it('has a weak device draw six flights at most', () => {
    expect(MOST_FLYING).toEqual({ lite: 6, full: Infinity });
});
