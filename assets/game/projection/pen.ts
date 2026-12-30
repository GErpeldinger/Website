import { diceOf, type Dice } from './dice';
import type { Color } from './scene';
import { segments, type Point, type Polygon } from './vector';

// What a scene becomes: numbers for the graphics card. The projector reads them by this layout.
export interface Picture {
    dots: Float32Array;
    lines: Float32Array;
    hull: Float32Array;
}
export const LAYOUT = {
    // Where, then size in px, brightness, heat and a roll, then color and strength.
    dots: [3, 4, 2],
    // From, to, then width in px, brightness, heat and a roll, then color and strength.
    lines: [3, 3, 4, 2],
    // Where and how much it glows, below 0 if it lights up at night, then color and strength.
    hull: [4, 2],
} as const satisfies Record<keyof Picture, readonly number[]>;

// Heat goes from deep blue, at 0, to white, at 1. Above, it marks what is brighter at night.
const AT_NIGHT = 2;
export const WARM_AT_NIGHT = 4;

// What a line is for: its width in px, brightness and heat.
export type Stroke = readonly [width: number, bright: number, heat: number];
const strokes = {
    edge: [1.5, 1.05, 0.74],
    detail: [1, 0.74, 0.56],
    fine: [0.8, 0.42, 0.4],
    hot: [1.6, 1.3, 1],
    beam: [2.4, 1.9, 1 + AT_NIGHT],
} as const satisfies Record<string, Stroke>;
export type Role = keyof typeof strokes;

// Draws one scene: the shapes tell it what, and it keeps the numbers.
export class Pen {
    roll: Dice = diceOf('');

    readonly #dots: number[] = [];
    readonly #lines: number[] = [];
    readonly #hull: number[] = [];
    readonly #colors: Record<string, Color>;
    #aside = 0;
    #ink: [light: number, strength: number] = [0, 0];

    constructor(
        // Where the scene is seen from, and the height of its floor.
        readonly eye: Point,
        readonly floor: number,
        // From 1 down on a small screen: how many of the dots are drawn.
        readonly density: number,
        colors: Record<string, Color>,
    ) {
        this.#colors = colors;
    }

    // A new object: its own dice, and how far it slides sideways.
    start(name: string, aside: number): void {
        this.roll = diceOf(name);
        this.#aside = aside;
    }

    dip(name: string): void {
        const color = this.#colors[name];
        if (!color) {
            throw new Error(`The scene has no color "${name}".`);
        }
        // Below 0 for a plant: one number says both.
        const light = parseInt(color.light.slice(1), 16);
        this.#ink = [color.plant ? -light : light, color.strength];
    }

    dot(at: Point, size: number, bright: number, heat: number): void {
        const [x, y, z] = at;
        this.#dots.push(x + this.#aside, y, z);
        this.#dots.push(size, bright, heat, this.roll(), ...this.#ink);
    }

    // The hint of its color that a wall takes: a strength below 0 marks it.
    hint(at: Point, size: number, bright: number): void {
        const [light] = this.#ink;
        this.#dots.push(at[0] + this.#aside, at[1], at[2]);
        this.#dots.push(size, bright, 0.5, this.roll(), light, -1);
    }

    line(from: Point, to: Point, stroke: Stroke): void {
        for (const [x, y, z] of [from, to]) {
            this.#lines.push(x + this.#aside, y, z);
        }
        this.#lines.push(...stroke, this.roll(), ...this.#ink);
    }

    draw(points: readonly Point[], role: Role, light = 1): void {
        const [width, bright, heat] = strokes[role];
        for (const [from, to] of segments(points)) {
            this.line(from, to, [width, bright * light, heat]);
        }
    }

    // A convex surface, that hides what is behind it.
    cover(corners: Polygon, glow = 0): void {
        const [first, ...others] = corners;
        for (const [second, third] of segments(others)) {
            for (const [x, y, z] of [first, second, third]) {
                this.#hull.push(x + this.#aside, y, z, glow, ...this.#ink);
            }
        }
    }

    picture(): Picture {
        return {
            dots: new Float32Array(this.#dots),
            lines: new Float32Array(this.#lines),
            hull: new Float32Array(this.#hull),
        };
    }
}

// Two pictures in one.
export const joined = (one: Picture, other: Picture): Picture => {
    const both = (layer: keyof Picture): Float32Array => {
        const all = new Float32Array(one[layer].length + other[layer].length);
        all.set(one[layer]);
        all.set(other[layer], one[layer].length);
        return all;
    };
    return { dots: both('dots'), lines: both('lines'), hull: both('hull') };
};
