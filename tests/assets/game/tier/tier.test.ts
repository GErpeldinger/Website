import { describe, expect, it } from 'vitest';
import {
    LITE_BELOW_FPS,
    SLOWEST_CAP_FPS,
    STEADY,
    tierFor,
} from '../../../../assets/game/tier/tier';

const FULL = { tier: 'full' };

describe('tierFor', () => {
    it.each([60, 144, LITE_BELOW_FPS])(
        'is full at %d frames a second, even irregular',
        (fps) => {
            expect(tierFor({ fps, steady: 0.5 })).toStrictEqual(FULL);
        },
    );

    it('is lite when fewer frames come, at no regular pace', () => {
        const steady = STEADY - 0.01;
        expect(tierFor({ fps: LITE_BELOW_FPS - 0.1, steady }).tier).toBe(
            'lite',
        );
        expect(tierFor({ fps: 24, steady }).tier).toBe('lite');
    });

    it.each([30, 25, SLOWEST_CAP_FPS])(
        'is full at a regular %d: something holds the frames back, not the device',
        (fps) => {
            expect(tierFor({ fps, steady: STEADY })).toStrictEqual(FULL);
        },
    );

    it('is lite under the slowest cap, however regular', () => {
        expect(tierFor({ fps: SLOWEST_CAP_FPS - 0.1, steady: 1 }).tier).toBe(
            'lite',
        );
    });

    it('gives the benefit of the doubt when the probe measured nothing', () => {
        expect(tierFor(undefined)).toStrictEqual(FULL);
    });

    it('says why it is lite, with what was measured', () => {
        expect(tierFor({ fps: 29.97, steady: 0.516 }).reason).toBe(
            'Lite tier, without the hologram and the tornado: 30 frames a second, 52 % of them regular.',
        );
    });
});
