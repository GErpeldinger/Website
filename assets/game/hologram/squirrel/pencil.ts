import { clamp, lerp, steps } from '../../projection/vector';
import { eyeOf, limbsOf, type Circle, type Limb } from './body';
import type { Pose } from './poses';

// Where to draw it: its feet, its height and one pixel of the page, in pixels of the canvas.
export interface Paper {
    pen: CanvasRenderingContext2D;
    at: readonly [x: number, y: number];
    unit: number;
    pixels: number;
}

export interface Figure {
    pose: Pose;
    turn: number;
    // It faces the left.
    flipped: boolean;
}

export interface Inks {
    coat: string;
    belly: string;
}

const TURN = 2 * Math.PI;

const channelsOf = (light: string): number[] =>
    [1, 3, 5].map((at) => parseInt(light.slice(at, at + 2), 16) / 255);

// What its shadows keep of the cyan of the light.
const SHADOW = [0, 0.09, 0.2];

// A color of the scene in the light of the hologram, at a heat from 0 to 1: `tint` of the shaders
// (shaders/light.glsl).
export const tint = (light: string, heat: number, opacity = 1): string => {
    const channels = channelsOf(light).map((channel, i) => {
        const low = channel * 0.42 + (SHADOW[i] ?? 0);
        const high = lerp(channel, 1, 0.5);
        const lit =
            lerp(low, channel, clamp(heat * 2, 0, 1)) +
            (high - channel) * clamp(heat * 2 - 1, 0, 1);
        return Math.round(Math.min(1, lit * 1.15) * 255);
    });
    return `rgb(${channels.join(' ')} / ${String(opacity)})`;
};

// All its limbs in one path, each larger by `more`: one color covers them once, where they overlap too.
const shapeOf = (limbs: readonly Limb[], more: number): Path2D => {
    const path = new Path2D();
    for (const { from, to } of limbs) {
        const [x0, y0, r0] = [from[0], from[1], Math.max(0, from[2] + more)];
        const [x1, y1, r1] = [to[0], to[1], Math.max(0, to[2] + more)];
        const far = Math.max(Math.hypot(x1 - x0, y1 - y0), 0.001);
        const way = Math.atan2(y1 - y0, x1 - x0);
        const open = Math.acos(clamp((r0 - r1) / far, -1, 1));
        path.moveTo(
            x0 + r0 * Math.cos(way + open),
            y0 + r0 * Math.sin(way + open),
        );
        path.arc(x0, y0, r0, way + open, way - open + TURN);
        path.arc(x1, y1, r1, way - open, way + open);
        path.closePath();
    }
    return path;
};

// A dot every so many pixels of the page, and how large.
const PITCH = 2.8;
const DOT = 0.62;

// A screen of dots, as on the walls, that moves with it.
const screenOf = ({ at: [x, y], unit, pixels }: Paper): Path2D => {
    const path = new Path2D();
    const pitch = PITCH * pixels;
    const reach = unit * 1.7;
    let row = 0;
    for (const dotY of steps(y - reach, y + reach, pitch * 0.8)) {
        const first = x - reach + (row % 2) * (pitch / 2);
        for (const dotX of steps(first, x + reach, pitch)) {
            path.moveTo(dotX, dotY);
            path.arc(dotX, dotY, DOT * pixels, 0, TURN);
        }
        row += 1;
    }
    return path;
};

// The squirrel in lines and dots of light, as the rest of the picture: an outline that glows, and a
// screen of dots over a surface that half hides what is behind it.
export const sketch = (
    paper: Paper,
    { pose, turn, flipped }: Figure,
    { coat, belly }: Inks,
): void => {
    const { pen, at, unit, pixels } = paper;
    const put = ([x, y, radius]: Circle): Circle => [
        at[0] + (flipped ? -x : x) * unit,
        at[1] - y * unit,
        radius * unit,
    ];
    const limbs = limbsOf(pose, turn).map(({ from, to, fur }): Limb => ({
        from: put(from),
        to: put(to),
        fur,
    }));
    const fill = (path: Path2D, ink: string): void => {
        pen.fillStyle = ink;
        pen.fill(path);
    };
    const inside = shapeOf(limbs, -0.55 * pixels);
    pen.save();
    fill(shapeOf(limbs, 2.2 * pixels), tint(coat, 0.74, 0.18));
    fill(shapeOf(limbs, 0.6 * pixels), tint(coat, 0.74));
    pen.globalCompositeOperation = 'destination-out';
    fill(inside, '#000');
    pen.globalCompositeOperation = 'source-over';
    fill(inside, tint(coat, 0, 0.55));
    fill(inside, tint(coat, 0.45, 0.5));
    fill(
        shapeOf(
            limbs.filter(({ fur }) => fur === 'belly'),
            0,
        ),
        tint(belly, 0.6, 0.8),
    );
    pen.clip(inside);
    fill(screenOf(paper), tint(coat, 0.8, 0.8));
    const [eyeX, eyeY] = put([...eyeOf(pose, turn), 0]);
    const eye = new Path2D();
    eye.arc(eyeX, eyeY, Math.max(0.8 * pixels, unit * 0.035), 0, TURN);
    fill(eye, '#fff');
    pen.restore();
};
