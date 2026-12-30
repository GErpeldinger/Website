import type { Point } from '../../events/game_events';

const SHARPEST = 2;
// About what a laptop's screen holds twice as sharp: a larger page is drawn less so.
const MOST_PIXELS = 4e6;

// A band of the page as wide as it is, over the picture: a canvas that is only there when something is drawn.
export class Layer {
    readonly #element = document.createElement('canvas');
    readonly #pen: CanvasRenderingContext2D | null;
    // Its top on the page, and its pixels in one of the page.
    #top = 0;
    #pixels = 1;

    constructor() {
        this.#element.className = 'power-line';
        this.#element.ariaHidden = 'true';
        this.#pen = this.#element.getContext('2d');
    }

    get pixels(): number {
        return this.#pixels;
    }

    // Takes that band, and is blank.
    fit(top: number, bottom: number, width: number): void {
        const height = bottom - top;
        const pixels = Math.min(
            SHARPEST,
            devicePixelRatio,
            Math.sqrt(MOST_PIXELS / (width * height)),
        );
        const element = this.#element;
        element.width = Math.round(width * pixels);
        element.height = Math.round(height * pixels);
        element.style.width = `${String(width)}px`;
        element.style.height = `${String(height)}px`;
        element.style.transform = `translateY(${String(top)}px)`;
        this.#top = top;
        this.#pixels = pixels;
    }

    // A blank band, right over the picture, and what draws on it. Nothing where the browser gives no pen.
    show(picture: HTMLElement): CanvasRenderingContext2D | null {
        const element = this.#element;
        if (this.#pen && !element.parentElement) {
            picture.after(element);
        }
        this.#pen?.clearRect(0, 0, element.width, element.height);
        return this.#pen;
    }

    hide(): void {
        this.#element.remove();
    }

    // A point of the page, in its pixels.
    at({ x, y }: Point): Point {
        return { x: x * this.#pixels, y: (y - this.#top) * this.#pixels };
    }
}
