import { LAYOUT } from '../pen';
import { clamp } from '../vector';
import {
    fadedAt,
    hinted,
    inkOf,
    laid,
    litOf,
    matteOf,
    paleAt,
    smoothstep,
} from './ink';
import { depthOf, NEARER, type Lens } from './lens';
import type { Plate, Setting } from './plate';

const SIZE = LAYOUT.dots.reduce((sum, part) => sum + part, 0);
// Dots painted without a pause.
const AT_ONCE = 512;

type Grain = readonly [
    x: number,
    y: number,
    z: number,
    size: number,
    bright: number,
    heat: number,
    delay: number,
    light: number,
    strength: number,
];

const paintGrain = (
    plate: Plate,
    [ax, ay, az, wideness, bright, heat, , light, own]: Grain,
    lens: Lens,
    { look, camera: { focus }, view: { quiet: least, grain } }: Setting,
): void => {
    const { pixels, quiet, scan } = plate;
    const { x, y, z } = lens(ax, ay, az);
    const middle = plate.pixelAt(x, y);
    if (middle === undefined) {
        return;
    }
    const depth = depthOf(z * NEARER);
    const size =
        wideness * grain * clamp((focus / z) ** 0.45, 0.75, 1.7) * pixels;
    // A dot thinner than a pixel is a dimmer one.
    const thin = Math.min(1, size) ** 2;
    const calm = quiet[middle] ?? 1;
    const spot = hinted({ bright, heat, light, strength: fadedAt(own, z) });
    const ink = inkOf(
        litOf(spot, paleAt(calm, least), look),
        matteOf(spot.light, spot.strength, look),
    );
    const half = (Math.max(size, 1) + 0.6) / 2;
    const reach = Math.ceil(half);
    for (let down = -reach; down <= reach; down += 1) {
        for (let aside = -reach; aside <= reach; aside += 1) {
            const i = plate.pixelAt(x + aside, y + down);
            if (i !== undefined && plate.shows(i, depth)) {
                const [col, row] = [
                    Math.floor(x) + aside,
                    Math.floor(y) + down,
                ];
                const away = Math.hypot(col + 0.5 - x, row + 0.5 - y) / half;
                const round = 1 - smoothstep(0.55, 1, away);
                const much = round * (scan[row] ?? 1) * calm * thin;
                plate.lay(i, laid(ink, much, look));
            }
        }
    }
};

// The screens of dots, the leaves and the grass (hologram/shaders/dots.vert.glsl).
export function* paintGrains(
    plate: Plate,
    dots: Float32Array,
    lens: Lens,
    setting: Setting,
): Generator<void> {
    for (let at = 0; at < dots.length; at += SIZE) {
        if (at % (SIZE * AT_ONCE) === 0) {
            yield;
        }
        const grain = [...dots.subarray(at, at + SIZE)] as unknown as Grain;
        paintGrain(plate, grain, lens, setting);
    }
}
