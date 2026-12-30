import { describe, expect, it } from 'vitest';
import { HOUSE } from '../../../../assets/game/projection/house';
import { land } from '../../../../assets/game/projection/land';
import { inHisOwn, scaleOn } from '../../../../assets/game/projection/stature';
import { viewOf } from '../../../../assets/game/projection/view';

const page = (
    width: number,
    height: number,
    low?: { left: number; right: number },
): Parameters<typeof scaleOn>[0] => ({
    width,
    height,
    ground: height - 92,
    low,
});

describe('how big the monkey is', () => {
    it.each([
        [1280, 800, 88],
        [1440, 900, 99],
        [1920, 1080, 119],
        [3840, 2160, 239],
    ])('is the scene’s on %d by %d: %d px', (width, height, tall) => {
        expect(Math.round(72 * scaleOn(page(width, height)))).toBe(tall);
    });

    it('is never under 72 px', () => {
        expect(scaleOn(page(887, 941))).toBe(1);
        expect(scaleOn(page(375, 812))).toBe(1);
        expect(scaleOn(page(844, 390, { left: 0, right: 0 }))).toBe(1);
    });

    it('is 67 cm where the road starts', () => {
        const at = page(1920, 1080);
        const view = viewOf(at, HOUSE);
        const {
            camera: { eye, yaw },
            floor,
            road,
        } = HOUSE;
        const [head, soles] = [floor + 0.67, floor].map(
            (y) =>
                land(
                    [
                        eye[0] + Math.sin(yaw) * road,
                        y,
                        eye[2] + Math.cos(yaw) * road,
                    ],
                    HOUSE.camera,
                    view,
                ).y,
        ) as [number, number];

        expect(soles).toBeCloseTo(at.ground);
        expect(soles - head).toBeCloseTo(72 * scaleOn(at));
    });
});

it('gives him the view in his own px, and leaves the rest of it', () => {
    const view = viewOf(page(1920, 1080), HOUSE);
    expect(inHisOwn(view, 2)).toEqual({
        ...view,
        width: 960,
        center: view.center / 2,
        horizon: view.horizon / 2,
        focal: view.focal / 2,
    });
});
