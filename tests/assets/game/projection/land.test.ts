import { describe, expect, it } from 'vitest';
import { land } from '../../../../assets/game/projection/land';

const view = { center: 500, horizon: 300, focal: 100 };

describe('where a point of the scene lands', () => {
    it('is straight ahead at the center and the horizon, at its distance', () => {
        expect(land([1, 2, 7], { eye: [1, 2, -3], yaw: 0 }, view)).toEqual({
            x: 500,
            y: 300,
            depth: 10,
        });
    });

    it('is aside and up by its slope, so by less the farther it is', () => {
        const camera = { eye: [1, 2, -3], yaw: 0 } as const;

        expect(land([3, 3, 7], camera, view)).toEqual({
            x: 520,
            y: 290,
            depth: 10,
        });
        expect(land([3, 3, 17], camera, view)).toEqual({
            x: 510,
            y: 295,
            depth: 20,
        });
    });

    it('turns with the eye, to the right for a positive angle', () => {
        const camera = { eye: [1, 0, 2], yaw: Math.PI / 6 } as const;
        const { x, y, depth } = land([5, 1, 2], camera, view);

        expect(depth).toBeCloseTo(2);
        expect(x).toBeCloseTo(500 + (100 * 4 * Math.cos(Math.PI / 6)) / 2);
        expect(y).toBeCloseTo(250);
    });
});
