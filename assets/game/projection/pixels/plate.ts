import { lerp } from '../vector';
import type { Look } from '../looks';
import type { Camera } from '../scene';
import type { View } from '../view';
import { smoothstep, type Laid } from './ink';
import { FRONT } from './lens';

// What the picture is painted for: `quiet` is where the text is, as x, y, width and height one after the
// other, and `pixels` those of the plate in one of the page.
export interface Setting {
    // The page, down to its road: nothing is painted under that.
    view: View;
    camera: Camera;
    look: Look;
    quiet: readonly number[];
    pixels: number;
}

// How far around the text the light fades.
const FADE = 46;

// The pixels of a picture that is painted by the processor: what the graphics card keeps for the hologram.
export class Plate {
    readonly wide: number;
    readonly high: number;
    readonly pixels: number;
    // Red, green, blue and how much they cover, already multiplied by it until `develop`.
    readonly bytes: Uint8ClampedArray<ArrayBuffer>;
    // How far the nearest surface is, from -1 to 1 (`depthOf`), and what is left of the light behind the text.
    readonly depths: Float32Array;
    readonly quiet: Float32Array;
    // One line of light in two is dimmer, 3 px apart, as on an old screen.
    readonly scan: Float32Array;

    constructor({
        view: { width, height, ground },
        pixels,
    }: Pick<Setting, 'view' | 'pixels'>) {
        this.wide = Math.round(width * pixels);
        this.high = Math.round(ground * pixels);
        this.pixels = pixels;
        const count = this.wide * this.high;
        this.bytes = new Uint8ClampedArray(count * 4);
        this.depths = new Float32Array(count).fill(1);
        this.quiet = new Float32Array(count).fill(1);
        this.scan = Float32Array.from({ length: this.high }, (_, row) => {
            const line = (height * pixels - row - 0.5) / (3 * pixels);
            return line - Math.floor(line) < 0.5 ? 0.84 : 1;
        });
    }

    // Lays a light over what is there.
    lay(at: number, [red, green, blue, covers]: Laid): void {
        const { bytes } = this;
        const i = at * 4;
        const cover = Math.min(1, covers);
        const left = 1 - cover;
        bytes[i] = Math.min(1, red) * 255 + (bytes[i] ?? 0) * left;
        bytes[i + 1] = Math.min(1, green) * 255 + (bytes[i + 1] ?? 0) * left;
        bytes[i + 2] = Math.min(1, blue) * 255 + (bytes[i + 2] ?? 0) * left;
        bytes[i + 3] = cover * 255 + (bytes[i + 3] ?? 0) * left;
    }

    // These rows as a canvas takes them, with their colors no longer multiplied. It has no light brighter than
    // what it covers with, or the brightest channel alone would lose some.
    develop(from: number, to: number): void {
        const { bytes, wide } = this;
        for (let i = from * wide * 4; i < to * wide * 4; i += 4) {
            const red = bytes[i] ?? 0;
            const green = bytes[i + 1] ?? 0;
            const blue = bytes[i + 2] ?? 0;
            const cover = Math.max(red, green, blue, bytes[i + 3] ?? 0);
            const much = 255 / Math.max(1, cover);
            bytes[i] = red * much;
            bytes[i + 1] = green * much;
            bytes[i + 2] = blue * much;
            bytes[i + 3] = cover;
        }
    }

    // Whether a light this deep shows on a pixel: nothing nearer hides it.
    shows(at: number, depth: number): boolean {
        return depth >= FRONT && depth <= (this.depths[at] ?? 1);
    }

    // The pixel at a point, or none past the edges.
    pixelAt(x: number, y: number): number | undefined {
        const [col, row] = [Math.floor(x), Math.floor(y)];
        return col >= 0 && col < this.wide && row >= 0 && row < this.high
            ? row * this.wide + col
            : undefined;
    }

    // Dims the light behind a text, down to `least`. A box of no width is no text.
    hush(
        [x = 0, y = 0, width = 0, height = 0]: readonly number[],
        least: number,
    ): void {
        if (width === 0) {
            return;
        }
        const { pixels, wide, high, quiet } = this;
        const within = (at: number, most: number): number =>
            Math.min(most, Math.max(0, Math.round(at * pixels)));
        const right = within(x + width + FADE, wide);
        const bottom = within(y + height + FADE, high);
        // Stryker disable next-line EqualityOperator: nothing fades that far
        for (let row = within(y - FADE, high); row < bottom; row += 1) {
            const down = (row + 0.5) / pixels;
            const above = Math.max(y - down, down - y - height, 0);
            for (let col = within(x - FADE, wide); col < right; col += 1) {
                const along = (col + 0.5) / pixels;
                const aside = Math.max(x - along, along - x - width, 0);
                const near =
                    1 - smoothstep(0, FADE, Math.sqrt(aside ** 2 + above ** 2));
                const i = row * wide + col;
                quiet[i] = Math.min(quiet[i] ?? 1, lerp(1, least, near));
            }
        }
    }
}
