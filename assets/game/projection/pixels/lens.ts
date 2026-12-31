import type { Camera } from '../scene';
import type { View } from '../view';

// Where a point of the scene lands on the plate, in its pixels, and how far it is.
export interface Landed {
    x: number;
    y: number;
    z: number;
}

// What is nearer than the front of the picture, and past its back.
export const FRONT = -1;

// How deep a point is on the plate, from the front of the picture to its back: it goes evenly along a line of the
// page (hologram/shaders/place.glsl).
export const depthOf = (z: number): number => 1 - 6 / z;

// What is drawn on a surface is brought this much nearer, or the surface would hide it.
export const NEARER = 0.985;

export type Lens = (x: number, y: number, z: number) => Landed;

// The camera, as the shaders have it: a point behind the eye is brought before it.
export const lensOf = (
    { eye, yaw }: Pick<Camera, 'eye' | 'yaw'>,
    { center, horizon, focal }: Pick<View, 'center' | 'horizon' | 'focal'>,
    pixels: number,
): Lens => {
    const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
    return (x, y, z) => {
        const dx = x - eye[0];
        const dz = z - eye[2];
        const away = Math.max(sin * dx + cos * dz, 0.4);
        return {
            x: (center + (focal * (cos * dx - sin * dz)) / away) * pixels,
            y: (horizon - (focal * (y - eye[1])) / away) * pixels,
            z: away,
        };
    };
};
