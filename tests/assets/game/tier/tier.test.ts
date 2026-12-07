import { describe, expect, it } from 'vitest';
import { LITE_BELOW_FPS, tierFor } from '../../../../assets/game/tier/tier';

describe('tierFor', () => {
    it('is full at 60 frames a second and above', () => {
        expect(tierFor(60)).toBe('full');
        expect(tierFor(144)).toBe('full');
    });

    it('is lite when the frame rate is under the threshold', () => {
        expect(tierFor(LITE_BELOW_FPS - 0.1)).toBe('lite');
        expect(tierFor(24)).toBe('lite');
    });

    it('is full at exactly the threshold', () => {
        expect(tierFor(LITE_BELOW_FPS)).toBe('full');
    });

    it('gives the benefit of the doubt when the probe measured nothing', () => {
        expect(tierFor(undefined)).toBe('full');
    });
});
