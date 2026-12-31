import { COLOR, WALLS, type Look } from '../looks';
import { clamp, lerp } from '../vector';

// The color and the strength of the light, as the shaders make them (hologram/shaders/light.glsl): a
// change to one changes the other.
export type Rgb = readonly [red: number, green: number, blue: number];

const WARM: Rgb = [1, 0.68, 0.3];
const LOW: Rgb = [0.03, 0.27, 0.62];
const CYAN: Rgb = [0.12, 0.76, 1];
const HIGH: Rgb = [0.93, 0.99, 1];
// What the shadows of a color keep of the cyan.
const SHADE: Rgb = [0, 0.09, 0.2];

export const smoothstep = (from: number, to: number, x: number): number => {
    const t = clamp((x - from) / (to - from), 0, 1);
    return t * t * (3 - 2 * t);
};

export const each = (change: (channel: 0 | 1 | 2) => number): Rgb => [
    change(0),
    change(1),
    change(2),
];

export const between = (from: Rgb, to: Rgb, t: number): Rgb =>
    each((i) => lerp(from[i], to[i], t));

export const times = (color: Rgb, much: number): Rgb =>
    each((i) => color[i] * much);

// Behind the text the colors pale too.
export const paleAt = (quiet: number, least: number): number =>
    1 - (0.55 * (1 - quiet)) / (1 - least);

// The strength of a color: the further away, the more cyan.
export const fadedAt = (strength: number, z: number): number =>
    strength > 0.99 ? 1 : strength * lerp(1, 0.7, smoothstep(20, 55, z));

const unpack = (light: number): Rgb => {
    const n = Math.abs(light);
    return [
        Math.floor(n / 65536) / 255,
        (Math.floor(n / 256) % 256) / 255,
        (n % 256) / 255,
    ];
};

export const dyeOf = (light: number, warm: number, night: number): Rgb =>
    between(unpack(light), WARM, warm * Math.min(1, night * 1.4));

// How much of its own color shows.
export const shareOf = (
    strength: number,
    warm: number,
    night: number,
): number =>
    Math.max(
        -strength,
        Math.max(0, strength) ** ((1 - COLOR) / COLOR),
        warm * night,
    );

// How much a plant is drawn in its own darker color, by day.
export const matteOf = (
    light: number,
    strength: number,
    { night, over }: Look,
): number =>
    light >= 0 || over <= 0
        ? 0
        : (1 - night) * smoothstep(0, 0.5, shareOf(strength, 0, night));

const through = (low: Rgb, middle: Rgb, high: Rgb, heat: number): Rgb =>
    between(
        between(low, middle, Math.min(1, heat * 2)),
        high,
        Math.max(0, heat * 2 - 1),
    );

const tinted = (heat: number, color: Rgb): Rgb =>
    through(
        each((i) => color[i] * 0.42 + SHADE[i]),
        color,
        each((i) => lerp(color[i], 1, 0.5)),
        heat,
    );

// A dot or a line: how bright and how hot it is, and its color with its strength.
export interface Spot {
    bright: number;
    heat: number;
    light: number;
    strength: number;
}

// `keep` is how much of its color it keeps.
export const litOf = (
    { bright, heat, light, strength }: Spot,
    keep: number,
    look: Look,
): Rgb => {
    const { night, power } = look;
    const glows = Number(heat >= 1.5);
    const warm = Number(heat >= 3.5);
    const hot = clamp(heat - 2 * (glows + warm) + 0.3 * glows * night, 0, 1);
    const matte = matteOf(light, strength, look);
    const own = lerp(shareOf(strength, warm, night) * keep, 1, matte);
    const color = times(
        tinted(lerp(hot, 0.5, matte), dyeOf(light, warm, night)),
        1.15 + 0.05 * COLOR * (1 - night),
    );
    return times(
        between(through(LOW, CYAN, HIGH, hot), color, own),
        bright * (1 + 1.6 * glows * night) * power,
    );
};

// The hint of its color that a wall takes, for a dot: it grows by brightness, and its hue turns early.
export const hinted = (spot: Spot): Spot => {
    if (spot.strength < 0) {
        return { ...spot, bright: spot.bright * 0.8 * WALLS, strength: -1 };
    }
    return spot.strength === 0
        ? { ...spot, strength: -smoothstep(0, 0.3, WALLS) }
        : spot;
};

// What a light leaves on the page: its color, and what it covers with where the sky is bright.
export interface Ink {
    light: Rgb;
    most: number;
    body: Rgb;
    matte: number;
}

export const inkOf = (light: Rgb, matte: number): Ink => {
    const most = Math.max(...light);
    const hue = times(light, 1 / Math.max(most, 0.0001));
    const vivid = 1 - Math.min(...hue);
    const dark = lerp(0.8, 1.6, smoothstep(0.25, 0.6, vivid));
    const leaf = each((i) => hue[i] ** dark * 0.64);
    return { light, most, body: between(hue, leaf, matte), matte };
};

// A color multiplied by how much it covers, and that.
export type Laid = readonly [
    red: number,
    green: number,
    blue: number,
    covers: number,
];

// So much of an ink. Light added to a bright sky vanishes: it then also covers what is behind it.
export const laid = (
    { light, most, body, matte }: Ink,
    much: number,
    { over, dense }: Look,
    cover = 1,
): Laid => {
    const bright = most * much;
    const thick = Math.min(1, bright * dense * Math.max(1, cover));
    const opaque = Math.min(1, thick * (1 + 0.5 * matte));
    const solid = Math.max(over, matte);
    const added = much * (1 - solid);
    const kept = opaque * solid;
    return [
        light[0] * added + body[0] * kept,
        light[1] * added + body[1] * kept,
        light[2] * added + body[2] * kept,
        most * added * cover + kept,
    ];
};
