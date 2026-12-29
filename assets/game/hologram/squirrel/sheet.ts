import type { Box } from '../../events/game_events';

// How far what is drawn reaches from its feet, for its height: a tail on a trunk hangs that low.
const ASIDE = 1.7;
const UP = 1.6;
const DOWN = 1.6;
// Its size goes by steps of so many pixels: setting it costs more than clearing it.
const STEP = 32;
const SHARPEST = 2;

export interface Spot {
    x: number;
    y: number;
    // How high what stands there is, in pixels of the page.
    unit: number;
}

// The small canvas an animal of the picture is drawn on: it follows it over the page, and only what is
// near it is ever drawn.
export class Sheet {
    readonly element = document.createElement('canvas');
    readonly #pen: CanvasRenderingContext2D | null;
    #left = 0;
    #top = 0;
    // Pixels of the canvas in one of the page.
    #pixels = 1;

    constructor() {
        this.element.className = 'squirrel';
        this.element.ariaHidden = 'true';
        this.#pen = this.element.getContext('2d');
    }

    // Blank again, around someone who stands there: the pen, and where the feet are on the canvas.
    place({ x, y, unit }: Spot):
        | {
              pen: CanvasRenderingContext2D;
              at: readonly [x: number, y: number];
              unit: number;
              pixels: number;
          }
        | undefined {
        const pen = this.#pen;
        if (!pen) {
            return undefined;
        }
        const pixels = Math.min(SHARPEST, devicePixelRatio);
        const width = Math.ceil((2 * ASIDE * unit) / STEP) * STEP;
        const height = Math.ceil(((UP + DOWN) * unit) / STEP) * STEP;
        // On whole pixels, or the browser would blur it.
        const left = Math.floor(x - width / 2);
        const top = Math.floor(y - (height * UP) / (UP + DOWN));
        const { element } = this;
        const { style } = element;
        const [wide, high] = [width, height].map((size) =>
            Math.round(size * pixels),
        ) as [number, number];
        if (element.width !== wide || element.height !== high) {
            element.width = wide;
            element.height = high;
            style.width = `${String(width)}px`;
            style.height = `${String(height)}px`;
        }
        pen.clearRect(0, 0, wide, high);
        style.transform = `translate(${String(left)}px, ${String(top)}px)`;
        this.#left = left;
        this.#top = top;
        this.#pixels = pixels;
        return {
            pen,
            at: [(x - left) * pixels, (y - top) * pixels],
            unit: unit * pixels,
            pixels,
        };
    }

    // Takes away what is in that rectangle of the page.
    hide({ x, y, width, height }: Box): void {
        const pixels = this.#pixels;
        this.#pen?.clearRect(
            (x - this.#left) * pixels,
            (y - this.#top) * pixels,
            width * pixels,
            height * pixels,
        );
    }
}
