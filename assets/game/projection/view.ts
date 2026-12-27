import type { Scene } from './scene';
import { clamp } from './vector';

// Where everything lands on the page, in CSS pixels, from the size of the page alone.
export interface View {
    width: number;
    height: number;
    // Straight ahead of the eye, and how many pixels a slope of 1 takes.
    center: number;
    horizon: number;
    focal: number;
    // Where the picture grows from, and the line it stops at: the page's own road.
    base: number;
    ground: number;
    // The size of a dot and of a line, 1 on a desktop.
    grain: number;
    // What is left of the light behind the text.
    quiet: number;
    // How many of the dots are drawn, and whether objects slide to stay in the frame.
    density: number;
    narrow: boolean;
    drone: { x: number; y: number; size: number };
    // Where the light comes from, and half the angle of its cone.
    lens: readonly [x: number, y: number];
    spread: number;
}

// The stylesheet's own limit (tokens.css).
const NARROW = 860;

// The page this was drawn on by eye: 1440 by 900 pixels, and this focal length.
const DRAWN = { width: 1440, height: 900, focal: 1173 };

// Few steps, so that a resize rarely draws the scene again.
const densityOf = (focal: number): number =>
    focal < 600 ? 0.4 : focal < 1000 ? 0.7 : focal < 1600 ? 1 : 1.6;

export const viewOf = (
    {
        width,
        height,
        ground,
    }: { width: number; height: number; ground: number },
    { camera, floor, road }: Pick<Scene, 'camera' | 'floor' | 'road'>,
): View => {
    const narrow = width <= NARROW;
    const focal = narrow
        ? Math.min(width * 1.2587, height * 0.7)
        : DRAWN.focal * Math.min(width / DRAWN.width, height / DRAWN.height);
    const size = focal / DRAWN.focal;
    // The farthest floor in sight, at the foot of the page, is where the page's road starts.
    const horizon = ground - (focal * (camera.eye[1] - floor)) / road;
    const drone = narrow
        ? { x: width - 69, y: 52, size: 104 }
        : { x: width / 2, y: 62 * size, size: 150 * size };
    const lens = [drone.x, drone.y + drone.size * 0.107] as const;
    return {
        width,
        height,
        center: narrow ? width * 0.515 : width / 2 + 106 * size,
        horizon,
        focal,
        base: horizon + focal * 0.063,
        ground,
        grain: clamp(size ** 0.36, 0.7, 1.5),
        quiet: narrow ? 0.1 : 0.16,
        density: densityOf(focal),
        narrow,
        drone,
        lens,
        spread:
            1.19 *
            Math.atan(Math.max(lens[0], width - lens[0]) / (ground - lens[1])),
    };
};
