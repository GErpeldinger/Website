import { beamOf } from '../looks';
import { diceOf } from '../dice';
import { lerp } from '../vector';
import {
    between,
    inkOf,
    laid,
    smoothstep,
    times,
    type Laid,
    type Rgb,
} from './ink';
import type { Plate, Setting } from './plate';

const DIM: Rgb = [0.05, 0.42, 0.72];
const BRIGHT: Rgb = [0.55, 0.93, 1];
// By day the haze takes a grass tone on the ground, so that the lawn reads as lit.
const GRASS: Rgb = [0.16, 0.42, 0.26];

// The dust: one speck in a few cells of so many px.
const CELL = 19;
// How finely the rays and the light are told apart.
const RAYS = 4096;
const LIGHTS = 1024;
// More than the brightest place has.
const MOST = 2;
// A slow gradient shows its bands: a grain under one step of color hides them. It comes back every 64 pixels.
const TILE = 64;

const hash = (n: number): number => {
    const x = Math.sin(n * 91.7) * 4375.85;
    return x - Math.floor(x);
};

const noise = (x: number): number => {
    const cell = Math.floor(x);
    return lerp(hash(cell), hash(cell + 1), smoothstep(0, 1, x - cell));
};

const speckAt = (x: number, y: number): number => {
    const [col, row] = [Math.floor(x / CELL), Math.floor(y / CELL)];
    // Stryker disable next-line EqualityOperator: no cell falls right on it
    if (hash(col * 3.3 + row * 71.1) < 0.72) {
        return 0;
    }
    const dx = x - (col + 0.2 + hash(col * 7.1 + row * 131.7) * 0.6) * CELL;
    const dy = y - (row + 0.2 + hash(col * 57.3 + row * 17.9) * 0.6) * CELL;
    return smoothstep(1.5, 0.5, Math.hypot(dx, dy));
};

// The cone of light from the drone, the dust in it, and the haze behind the picture
// (hologram/shaders/beam.frag.glsl).
export function* paintBeam(plate: Plate, setting: Setting): Generator<void> {
    const { look, view } = setting;
    const { width, height, ground, lens, spread } = view;
    const { wide, high, pixels, quiet } = plate;
    const beam = beamOf(1, look.power);
    const [, , , thick] = look.veil;
    const veil: Rgb = [look.veil[0], look.veil[1], look.veil[2]];
    const rays = Array.from({ length: RAYS }, (_, i) => {
        const angle = (i / RAYS - 0.5) * Math.PI;
        return (
            0.55 + 0.3 * noise(angle * 46 + 7) + 0.35 * noise(angle * 17 + 31)
        );
    });
    const lights = Array.from({ length: LIGHTS }, (_, i): Laid => {
        const light = (i / LIGHTS) * MOST;
        const color = times(
            between(DIM, BRIGHT, Math.min(1, light * 1.6)),
            light,
        );
        return laid(inkOf(color, 0), 1, look, 0.9);
    });
    const roll = diceOf('grain');
    const grains = Array.from({ length: TILE * TILE }, () => roll() - 0.5);
    for (const row of Array(high).keys()) {
        const y = (row + 0.5) / pixels;
        const dy = y - lens[1];
        const above = smoothstep(ground + 70, ground - 30, y);
        const poolY = ((y - ground - 14) / 74) ** 2;
        const deep =
            smoothstep(40, height * 0.42, dy) *
            smoothstep(ground + 2, ground - 6, y);
        const lawn =
            0.75 *
            look.over *
            (1 - look.night) *
            smoothstep(ground - 0.065 * width - 8, ground - 0.03 * width, y);
        const haze = between(veil, GRASS, lawn);
        for (let col = 0; col < wide; col += 1) {
            const i = row * wide + col;
            const x = (col + 0.5) / pixels;
            const dx = x - lens[0];
            const away = Math.sqrt(dx * dx + dy * dy) + 0.001;
            const angle = Math.atan2(dx, dy);
            const wideness = Math.abs(angle);
            const calm = quiet[i] ?? 1;
            const cone = smoothstep(spread, spread * 0.72, wideness) * above;
            const poolX = (x - lens[0] * 0.3 - 0.35 * width) / (height * 0.9);
            let light =
                0.1 * Math.exp(-(poolX * poolX + poolY) * 1.6) +
                0.9 * Math.exp(-away / 15);
            // Stryker disable next-line ConditionalExpression,EqualityOperator: it only saves time
            if (cone > 0) {
                const ray =
                    rays[Math.round((angle / Math.PI + 0.5) * RAYS)] ?? 0;
                light +=
                    cone *
                    ray *
                    0.62 *
                    (0.07 +
                        0.5 * Math.exp(-away / (height * 0.16)) +
                        0.2 * Math.exp(-away / (height * 0.62)));
                light +=
                    0.34 *
                    calm *
                    cone *
                    speckAt(dx, dy) *
                    smoothstep(40, 130, away) *
                    Math.exp(-away / (height * 0.5));
            }
            light *= beam * lerp(1, calm, 0.6);
            const [red, green, blue, covers] = lights[
                Math.round((light / MOST) * LIGHTS)
            ] ?? [0, 0, 0, 0];
            const under =
                thick *
                smoothstep(spread * 1.15, spread * 0.62, wideness) *
                deep *
                (1 - covers);
            const grain =
                // Stryker disable next-line EqualityOperator: no light is right on it
                light + under > 0.001
                    ? (grains[(row % TILE) * TILE + (col % TILE)] ?? 0) / 255
                    : 0;
            plate.lay(i, [
                red + haze[0] * under + grain,
                green + haze[1] * under + grain,
                blue + haze[2] * under + grain,
                covers + under + grain,
            ]);
        }
        if (row % 2 === 1) {
            yield;
        }
    }
}
