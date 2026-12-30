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

// The stylesheets' own limits, which tests/assets/styles/low_page.test.ts holds them to. A low page is a phone
// held sideways, or a window as flat.
export const LOW_PAGE = '(width >= 640px) and (height <= 500px)';
// Under this width, the drone is at the right of the name, and not after its first word.
export const LOW_AND_NARROW = 740;
const NARROW = 860;

// The page this was drawn on by eye: 1440 by 900 pixels, and this focal length.
const DRAWN = { width: 1440, height: 900, focal: 1173 };

// What `viewOf` is told of the page: its size and where its road starts. When it is low, also what a
// notch covers of its sides.
export interface Page {
    width: number;
    height: number;
    ground: number;
    low?: Sides | undefined;
}

interface Sides {
    left: number;
    right: number;
}

type Framing = Pick<View, 'focal' | 'center' | 'quiet' | 'drone'>;

const wide = ({ width, height }: Page): Framing => {
    const size = Math.min(width / DRAWN.width, height / DRAWN.height);
    return {
        focal: DRAWN.focal * size,
        center: width / 2 + 106 * size,
        quiet: 0.16,
        drone: { x: width / 2, y: 62 * size, size: 150 * size },
    };
};

const tall = ({ width, height }: Page): Framing => ({
    focal: Math.min(width * 1.2587, height * 0.7),
    center: width * 0.515,
    quiet: 0.1,
    drone: { x: width - 69, y: 52, size: 104 },
});

// The dock is at the right and the text high up: the house is as large as the height lets it, and the
// drone where the text leaves the sky free.
const low = ({ width, ground }: Page, { left, right }: Sides): Framing => {
    const narrow = width < LOW_AND_NARROW;
    return {
        focal: Math.min(ground * 1.5, width * 0.68),
        center: width * (narrow ? 0.52 : 0.575),
        quiet: 0.1,
        drone: narrow
            ? { x: width - right - 140, y: 32, size: 84 }
            : {
                  x: Math.max(left, 16) + Math.min(width * 0.32, 300),
                  y: 24,
                  size: 78,
              },
    };
};

// Few steps, so that a resize rarely draws the scene again.
const densityOf = (focal: number): number =>
    focal < 600 ? 0.4 : focal < 1000 ? 0.7 : focal < 1600 ? 1 : 1.6;

const isNarrow = ({ low: isLow, width }: Page): boolean =>
    !isLow && width <= NARROW;

const framingOf = (page: Page): Framing =>
    page.low ? low(page, page.low) : isNarrow(page) ? tall(page) : wide(page);

export const focalOf = (page: Page): number => framingOf(page).focal;

export const viewOf = (
    page: Page,
    { camera, floor, road }: Pick<Scene, 'camera' | 'floor' | 'road'>,
): View => {
    const { width, height, ground } = page;
    const narrow = isNarrow(page);
    const framing = framingOf(page);
    const { focal, drone } = framing;
    // The farthest floor in sight, at the foot of the page, is where the page's road starts.
    const horizon = ground - (focal * (camera.eye[1] - floor)) / road;
    const lens = [drone.x, drone.y + drone.size * 0.107] as const;
    return {
        ...framing,
        width,
        height,
        horizon,
        base: horizon + focal * 0.063,
        ground,
        grain: clamp((focal / DRAWN.focal) ** 0.36, 0.7, 1.5),
        density: densityOf(focal),
        narrow,
        lens,
        spread:
            1.19 *
            Math.atan(Math.max(lens[0], width - lens[0]) / (ground - lens[1])),
    };
};
