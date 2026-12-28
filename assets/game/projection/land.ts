import type { Camera } from './scene';
import type { Point } from './vector';
import type { View } from './view';

// Where a point of the scene lands on the page, in CSS pixels, and how far it is from the eye: what
// the shaders compute (hologram/shaders/place.glsl), for what the page puts in the picture.
export const land = (
    [x, y, z]: Point,
    { eye, yaw }: Pick<Camera, 'eye' | 'yaw'>,
    { center, horizon, focal }: Pick<View, 'center' | 'horizon' | 'focal'>,
): { x: number; y: number; depth: number } => {
    const [dx, dy, dz] = [x - eye[0], y - eye[1], z - eye[2]];
    const depth = Math.sin(yaw) * dx + Math.cos(yaw) * dz;
    const aside = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
    return {
        x: center + (focal * aside) / depth,
        y: horizon - (focal * dy) / depth,
        depth,
    };
};
