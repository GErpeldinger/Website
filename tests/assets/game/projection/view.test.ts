import { describe, expect, it } from 'vitest';
import { HOUSE } from '../../../../assets/game/projection/house';
import { land } from '../../../../assets/game/projection/land';
import { viewOf } from '../../../../assets/game/projection/view';

const page = (
    width: number,
    height: number,
    strip = 92,
): ReturnType<typeof viewOf> =>
    viewOf({ width, height, ground: height - strip }, HOUSE);

describe('viewOf', () => {
    it('frames a desktop as it was drawn', () => {
        const view = page(1440, 900);
        expect(view).toMatchObject({
            width: 1440,
            height: 900,
            center: 826,
            focal: 1173,
            ground: 808,
            grain: 1,
            quiet: 0.16,
            density: 1,
            narrow: false,
            drone: { x: 720, y: 62, size: 150 },
        });
        expect(view.horizon).toBeCloseTo(644.4, 1);
        expect(view.base).toBeCloseTo(718.3, 1);
        expect(view.lens[0]).toBe(720);
        expect(view.lens[1]).toBeCloseTo(78.05);
        expect(view.spread).toBeCloseTo(0.926, 3);
    });

    it('frames a phone', () => {
        const view = page(375, 812, 84);
        expect(view).toMatchObject({
            quiet: 0.1,
            density: 0.4,
            narrow: true,
            drone: { x: 306, y: 52, size: 104 },
        });
        expect(view.center).toBeCloseTo(193.1, 1);
        expect(view.focal).toBeCloseTo(472, 0);
        expect(view.horizon).toBeCloseTo(662.2, 1);
        expect(view.grain).toBeCloseTo(0.72, 2);
        expect(view.spread).toBeCloseTo(0.5, 1);
    });

    it('keeps the whole scene in a short page, narrow or wide', () => {
        const short = page(1440, 450);
        expect(short.focal).toBeCloseTo(1173 / 2);
        expect(short.center).toBeCloseTo(720 + 53);
        expect(short.drone).toEqual({ x: 720, y: 31, size: 75 });
        expect(page(900, 900).focal).toBeCloseTo(1173 * 0.625);
        expect(page(720, 900).focal).toBeCloseTo(630);
        expect(page(860, 400).narrow).toBe(true);
        expect(page(861, 400).narrow).toBe(false);
    });

    it('thins the dots in steps', () => {
        const heights = [460, 461, 767, 768, 1227, 1228];
        expect(heights.map((height) => page(4000, height).density)).toEqual([
            0.4, 0.7, 0.7, 1, 1, 1.6,
        ]);
        // A step starts at its focal length, here of exactly 600, 1000 and 1600 px.
        expect(page(860, 600 / 0.7).density).toBe(0.7);
        expect(page(4000, (900 * 1000) / 1173).density).toBe(1);
        expect(page(4000, (900 * 1600) / 1173).density).toBe(1.6);
    });

    it('keeps a dot visible on the smallest page, and fine on the largest', () => {
        expect(page(200, 300).grain).toBe(0.7);
        expect(page(8000, 5000).grain).toBe(1.5);
    });

    it.each([
        [1440, 900],
        [1024, 700],
        [2560, 1080],
        [375, 812],
        [320, 772],
    ])(
        'ends the floor where the road of a %i x %i page starts',
        (width, height) => {
            const view = page(width, height);
            const { eye, yaw } = HOUSE.camera;
            const nearest = [
                eye[0] + Math.sin(yaw) * HOUSE.road,
                HOUSE.floor,
                eye[2] + Math.cos(yaw) * HOUSE.road,
            ] as const;
            const { x, y } = land(nearest, HOUSE.camera, view);
            expect(x).toBeCloseTo(view.center);
            expect(y).toBeCloseTo(view.ground);
        },
    );
});
