import { between } from './vector';

// How a surface takes the light. The numbers were set by eye.
export interface Surface {
    // How much the whole surface glows.
    fill: number;
    // The dot screen: metres between two dots, and how bright the surface is at (u, v) metres on
    // it and at height y, from 0 to 1.
    screen?: {
        pitch: number;
        tone: (u: number, v: number, y: number) => number;
    };
    // It lights up at night, from the inside.
    lit?: boolean;
    // It sits behind the wall's surface, which has no hole: its glow is brought forward by this.
    behind?: number;
    // Every other dot takes the hint of color of a wall that stays blue.
    plaster?: boolean;
}

const fraction = (x: number): number => x - Math.floor(x);

const flat = (tone: number) => (): number => tone;

// A slanted reflection every so often.
const reflection =
    (u: number, v: number, offset: number, half: number, light: number) =>
    (x: number, y: number): number =>
        between(fraction(x * u + y * v) - offset, -half, half) ? light : 0;

const glare = reflection(0.9, -0.7, 0.5, 0.09, 0.16);
const windscreen = reflection(0.8, 0.9, 0.4, 0.12, 0.22);

const surfaces = {
    // A band of shade under the eaves, and a darker foot.
    render: {
        fill: 0.096,
        plaster: true,
        screen: {
            pitch: 0.105,
            tone: (u, v, y): number =>
                (0.345 + 0.07 * Math.sin(u * 1.7 + v)) *
                (between(y, 2.2, 2.75) ? 0.55 : 1) *
                (between(y, -Infinity, 0) ? 0.6 : 1),
        },
    },
    shade: { fill: 0.028, screen: { pitch: 0.15, tone: flat(0.165) } },
    fascia: { fill: 0.16, screen: { pitch: 0.075, tone: flat(0.82) } },
    enamel: { fill: 0.104, screen: { pitch: 0.085, tone: flat(0.32) } },
    curtain: {
        fill: 0.0252,
        lit: true,
        screen: {
            pitch: 0.1,
            tone: (u): number => 0.125 + 0.16 * Math.abs(Math.sin(u * 13)) ** 3,
        },
    },
    glass: {
        fill: 0.0235,
        lit: true,
        screen: { pitch: 0.1, tone: (u, v): number => 0.125 + glare(u, v) },
    },
    pane: {
        fill: 0.128,
        lit: true,
        screen: { pitch: 0.06, tone: flat(0.575) },
    },
    // The frame and the posts of a window, solid: they let none of its light through.
    frame: { fill: 0.7 },
    lamp: { fill: 0.4, lit: true, screen: { pitch: 0.05, tone: flat(0.95) } },
    paint: {
        fill: 0.08,
        screen: {
            pitch: 0.075,
            tone: (_u, _v, y): number => 0.28 + 0.25 * Math.max(0, y - 0.25),
        },
    },
    bonnet: {
        fill: 0.136,
        screen: {
            pitch: 0.065,
            tone: (u): number => 0.52 + 0.16 * Math.sin(u * 5),
        },
    },
    screen: {
        fill: 0.04,
        screen: {
            pitch: 0.09,
            tone: (u, v): number => 0.145 + windscreen(u, v),
        },
    },
    door: { fill: 0.0096, behind: 0.12 },
    tyre: { fill: 0.008 },
    // Drawn tile by tile (shapes/face.ts).
    tile: { fill: 0.024 },
    // Nothing to see, but it hides what is behind.
    none: { fill: 0 },
} satisfies Record<string, Surface>;

export type Material = keyof typeof surfaces;

export const materials: Record<Material, Surface> = surfaces;
