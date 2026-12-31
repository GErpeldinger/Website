import { COLOR, WALLS } from '../looks';
import { LAYOUT } from '../pen';
import type { Setting, Plate } from './plate';
import {
    between,
    dyeOf,
    each,
    fadedAt,
    inkOf,
    laid,
    paleAt,
    shareOf,
    smoothstep,
    times,
    type Laid,
    type Rgb,
} from './ink';
import { depthOf, type Landed, type Lens } from './lens';
import { fill, type Corner } from './spans';

const SIZE = LAYOUT.hull[0] + LAYOUT.hull[1];

const COLD: Rgb = [0.02, 0.42, 0.75];
const LIT: Rgb = [0.3, 0.9, 1];
const HINT: Rgb = [0.22, 0.079, 0.066];
const SKY: Rgb = [0.62, 0.86, 1];
// A red sky shows through the walls: a deep blue under them keeps them blue.
const UNDER: Rgb = [0.05, 0.14, 0.32];

// How finely the light behind the text and the sky in a window are told apart.
const STEPS = 24;

// A surface: how much it glows, below 0 for a window or a lamp, its color and how far it is.
interface Surface {
    glow: number;
    light: number;
    strength: number;
}

// A slanted patch of sky across the panes, and a thinner one beside it.
const reflectionAt = (x: number, y: number): number => {
    const at = (x + y * 0.55) / 118;
    const t = at - Math.floor(at);
    return (
        smoothstep(0.1, 0.16, t) -
        smoothstep(0.4, 0.46, t) +
        0.6 * (smoothstep(0.52, 0.55, t) - smoothstep(0.6, 0.63, t))
    );
};

// What a surface leaves on a pixel (hologram/shaders/hull.frag.glsl), `much` being what is left of the light there,
// `quiet` that behind the text and `sky` the reflection in a window.
const glowOf = (
    { glow: glows, light: color, strength }: Surface,
    { quiet, sky, much }: { quiet: number; sky: number; much: number },
    { look, view }: Setting,
): Laid => {
    const { night, power, over } = look;
    const warm = Math.max(0, -Math.sign(glows));
    const glow = Math.abs(glows) * (1 + 4.5 * warm * night);
    const share = shareOf(strength, warm, night);
    // Its own color shows less than on the lines and the dots, or half sand and half cyan would be grey.
    const own = warm ? share : share * share;
    const cyan = between(COLD, LIT, Math.min(1, glow * 4));
    const dyed = times(
        dyeOf(color, warm, night),
        (1.3 + 0.6 * COLOR) * (1 + 1.3 * warm * night * COLOR),
    );
    const mixed = between(cyan, dyed, own * paleAt(quiet, view.quiet));
    const hint = strength === 0 ? glow * WALLS : 0;
    const panes = 0.2 * (1 - night) * sky;
    const light = each(
        (i) => mixed[i] * glow * power + HINT[i] * hint + SKY[i] * panes,
    );
    const [red, green, blue, covers] = laid(
        inkOf(light, 0),
        much * quiet,
        look,
        1.8,
    );
    const under =
        strength <= 0 && glow > 0
            ? 0.6 * over * night * (1 - Math.min(1, covers))
            : 0;
    return [
        red + UNDER[0] * under,
        green + UNDER[1] * under,
        blue + UNDER[2] * under,
        covers + under,
    ];
};

// Finds the nearest surface of each pixel, as its number from 1 on, and leaves how deep it is on the plate.
function* placeSurfaces(
    plate: Plate,
    hull: Float32Array,
    lens: Lens,
): Generator<void, { surfaces: Surface[]; nearest: Uint16Array }> {
    const { wide, high, depths } = plate;
    const nearest = new Uint16Array(wide * high);
    const surfaces: Surface[] = [];
    for (let at = 0; at < hull.length; at += SIZE * 3) {
        const corners = [0, 1, 2].map((i): Landed => {
            const from = at + i * SIZE;
            const [x = 0, y = 0, z = 0] = hull.subarray(from, from + 3);
            return lens(x, y, z);
        }) as [Landed, Landed, Landed];
        const [glow = 0, light = 0, strength = 0] = hull.subarray(
            at + 3,
            at + SIZE,
        );
        const own = fadedAt(strength, corners[0].z);
        const name = surfaces.push({ glow, light, strength: own });
        const slope = slopeOf(corners);
        fill(
            corners.map(({ x, y }): Corner => [x, y]),
            plate,
            (y, left, right) => {
                for (let x = left; x < right; x += 1) {
                    const i = y * wide + x;
                    const depth = slope(x + 0.5, y + 0.5);
                    if (plate.shows(i, depth)) {
                        depths[i] = depth;
                        nearest[i] = name;
                    }
                }
            },
        );
        yield;
    }
    return { surfaces, nearest };
}

// The surfaces hide what is behind them, and glow a little: the nearest one of each pixel alone is painted, once.
export function* paintSurfaces(
    plate: Plate,
    hull: Float32Array,
    lens: Lens,
    setting: Setting,
): Generator<void> {
    const { wide, high, pixels, quiet, scan } = plate;
    const { surfaces, nearest } = yield* placeSurfaces(plate, hull, lens);
    // What was worked out, by how dim the row is, the surface, the light behind the text and the sky.
    const known: Record<number, Laid[][][]> = {};
    for (const y of Array(high).keys()) {
        const much = scan[y] ?? 1;
        const inRow = (known[much] ??= []);
        for (let x = 0; x < wide; x += 1) {
            const i = y * wide + x;
            const name = nearest[i] ?? 0;
            const surface = surfaces[name - 1];
            if (!surface) {
                continue;
            }
            const calm = Math.round((quiet[i] ?? 1) * STEPS);
            const sky =
                surface.glow < 0
                    ? Math.round(
                          reflectionAt((x + 0.5) / pixels, (y + 0.5) / pixels) *
                              STEPS,
                      )
                    : 0;
            const glow = (((inRow[name] ??= [])[calm] ??= [])[sky] ??= glowOf(
                surface,
                { quiet: calm / STEPS, sky: sky / STEPS, much },
                setting,
            ));
            plate.lay(i, glow);
        }
        if (y % 8 === 7) {
            yield;
        }
    }
}

// How deep a flat surface is at a pixel, from its corners.
const slopeOf = ([a, b, c]: readonly [Landed, Landed, Landed]): ((
    x: number,
    y: number,
) => number) => {
    const [from, one, other] = [depthOf(a.z), depthOf(b.z), depthOf(c.z)];
    const [bx, by, cx, cy] = [b.x - a.x, b.y - a.y, c.x - a.x, c.y - a.y];
    const area = bx * cy - by * cx;
    const across = ((one - from) * cy - (other - from) * by) / area;
    const down = ((other - from) * bx - (one - from) * cx) / area;
    return (x, y) => from + (x - a.x) * across + (y - a.y) * down;
};
