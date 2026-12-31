import { expect, it } from 'vitest';
import {
    depthOf,
    lensOf,
} from '../../../../../assets/game/projection/pixels/lens';

const view = { center: 40, horizon: 25, focal: 100 };

it('lands a point where the page has it, in the pixels of the plate', () => {
    const lens = lensOf({ eye: [1, 2, -3], yaw: 0 }, view, 1);
    expect(lens(1, 2, 7)).toEqual({ x: 40, y: 25, z: 10 });
    expect(lens(3, 5, 7)).toEqual({ x: 60, y: -5, z: 10 });
    const sharp = lensOf({ eye: [1, 2, -3], yaw: 0 }, view, 2);
    expect(sharp(3, 5, 7)).toEqual({ x: 120, y: -10, z: 10 });
});

it('turns with the camera', () => {
    const { x, y, z } = lensOf({ eye: [0, 0, 0], yaw: 0.3 }, view, 1)(2, 1, 10);
    expect([x, y, z].map((n) => Number(n.toFixed(3)))).toEqual([
        29.703, 15.142, 10.144,
    ]);
});

it('brings what is behind the eye before it', () => {
    const lens = lensOf({ eye: [0, 0, 0], yaw: 0 }, view, 1);
    expect(lens(1, 0, -5)).toEqual({ x: 290, y: 25, z: 0.4 });
});

it('goes from the front of the picture, 3 m away, to its back', () => {
    expect(depthOf(3)).toBe(-1);
    expect(depthOf(6)).toBe(0);
    expect(depthOf(60)).toBeCloseTo(0.9);
});
