import { LAYOUT } from '../pen';
import { lerp } from '../vector';
import {
    fadedAt,
    inkOf,
    laid,
    litOf,
    matteOf,
    paleAt,
    smoothstep,
} from './ink';
import { depthOf, NEARER, type Landed, type Lens } from './lens';
import type { Plate, Setting } from './plate';
import { fill, type Corner } from './spans';

const SIZE = LAYOUT.lines.reduce((sum, part) => sum + part, 0);
// Lines painted without a pause.
const AT_ONCE = 64;
// A line is painted by the light it has at so many steps of a pixel from its middle.
const FINE = 16;
// How far the glow of a line goes past it, in px: a hot one's goes farther.
const GLOW = 3;
const HOT_GLOW = 7;
// Brighter than this, a line is hot, and even on every row. In 32 bits, as the lines and the shaders have them.
const HOT = Math.fround(1.2);
const EVEN = Math.fround(1.1);
// Less light than the plate can hold.
const NOTHING = 0.002;

// How much light a line has at each distance of its middle (hologram/shaders/lines.frag.glsl).
const profileOf = (isHot: boolean, grain: number, pixels: number): number[] => {
    const width = Math.max(grain * 0.62, 0.5 / pixels);
    const reach = isHot ? 24 : 12;
    return Array.from({ length: reach * FINE }, (_, i) => {
        const away = i / FINE;
        const core =
            1 - smoothstep(width - 0.45 / pixels, width + 0.65 / pixels, away);
        const glow = isHot
            ? 0.55 *
              Math.exp(-away / 2.6) *
              Math.max(0, 1 - away / (width + 6.5))
            : 0.16 * Math.exp(-away / 1.3);
        return core + glow;
    });
};

type Profile = readonly number[];
type Stroke = readonly [
    ...from: [x: number, y: number, z: number],
    ...to: [x: number, y: number, z: number],
    width: number,
    bright: number,
    heat: number,
    delay: number,
    light: number,
    strength: number,
];

// The slanted box that a line and its glow are in, and where its light comes from.
const boxAround = (
    from: Landed,
    to: Landed,
    [ax, ay]: Corner,
    { half, end }: { half: number; end: number },
): Corner[] => {
    const [ox, oy] = [-ay * half, ax * half];
    const [sx, sy] = [from.x - ax * end, from.y - ay * end];
    const [ex, ey] = [to.x + ax * end, to.y + ay * end];
    return [
        [sx + ox, sy + oy],
        [ex + ox, ey + oy],
        [ex - ox, ey - oy],
        [sx - ox, sy - oy],
    ];
};

const paintStroke = (
    plate: Plate,
    [x0, y0, z0, x1, y1, z1, width, bright, heat, , light, own]: Stroke,
    { calm, hot, lens }: { calm: Profile; hot: Profile; lens: Lens },
    { look, view: { quiet: least, grain } }: Setting,
): void => {
    const { wide, pixels, quiet, scan } = plate;
    const from = lens(x0, y0, z0);
    const to = lens(x1, y1, z1);
    // One seen right from its end has no length, and doesn't show.
    const long = Math.max(0.001, Math.hypot(to.x - from.x, to.y - from.y));
    const [ax, ay] = [(to.x - from.x) / long, (to.y - from.y) / long];
    const isHot = bright > HOT;
    const profile = isHot ? hot : calm;
    // Its color where its middle is: only how bright it is changes along it.
    const middle = plate.pixelAt((from.x + to.x) / 2, (from.y + to.y) / 2);
    const there = middle === undefined ? 1 : (quiet[middle] ?? 1);
    const strength = fadedAt(own, from.z);
    const ink = inkOf(
        litOf({ bright, heat, light, strength }, paleAt(there, least), look),
        matteOf(light, strength, look),
    );
    const [near, far] = [depthOf(from.z * NEARER), depthOf(to.z * NEARER)];
    const box = boxAround(from, to, [ax, ay], {
        half: ((width * grain) / 2 + (isHot ? HOT_GLOW : GLOW)) * pixels,
        end: 0.4 * pixels,
    });
    fill(box, plate, (y, left, right) => {
        const down = y + 0.5 - from.y;
        const much = bright > EVEN ? 1 : (scan[y] ?? 1);
        for (let x = left; x < right; x += 1) {
            const i = y * wide + x;
            const along = x + 0.5 - from.x;
            const t = (along * ax + down * ay) / long;
            const away = Math.abs(down * ax - along * ay) / pixels;
            const lights =
                (profile[Math.round(away * FINE)] ?? 0) *
                much *
                (quiet[i] ?? 1);
            if (
                // Stryker disable next-line EqualityOperator: no light is right on it
                lights * ink.most > NOTHING &&
                plate.shows(i, lerp(near, far, t))
            ) {
                plate.lay(i, laid(ink, lights, look));
            }
        }
    });
};

export function* paintStrokes(
    plate: Plate,
    lines: Float32Array,
    lens: Lens,
    setting: Setting,
): Generator<void> {
    const { grain } = setting.view;
    const calm = profileOf(false, grain, plate.pixels);
    const hot = profileOf(true, grain, plate.pixels);
    for (let at = 0; at < lines.length; at += SIZE) {
        if (at % (SIZE * AT_ONCE) === 0) {
            yield;
        }
        const stroke = [...lines.subarray(at, at + SIZE)] as unknown as Stroke;
        paintStroke(plate, stroke, { calm, hot, lens }, setting);
    }
}
