import type { Point } from '../events/game_events';
import type { FrameEnvironment } from '../frame/frame';
import { pageSize } from '../page/page_size';
import type { Scenery } from '../ports/scenery';
import { HOUSE } from '../projection/house';
import type { PageBox } from '../projection/meters';
import type { Scene } from '../projection/scene';
import { LOW_PAGE, viewOf, type Page, type View } from '../projection/view';
import { Garden } from './garden';
import { PowerLine } from './line/line';
import type { Box, Taken } from './line/room';
import { boxOf, quietOf, sidesOf, takenBy } from './page_text';

// What the page gives to the picture behind it, moving or still.
export interface SiteOptions {
    // The slot behind the content, and the strip that the picture stops at.
    backdrop: HTMLElement;
    ground: HTMLElement;
    // The text that the picture dims behind.
    texts: readonly HTMLElement[];
    // What else nothing of the power line may be behind. Its `data-clear` is how much wider it may get on each
    // side, in px.
    clear?: readonly HTMLElement[];
    // The places of the boxes by the road, that the picture draws around.
    meters: readonly HTMLElement[];
    // What the page has in the picture: the figures that show on the power line (`data-figure`).
    board?: HTMLElement | undefined;
    // Told each time the picture comes, with the places it shows, or goes, with nothing: for what the
    // page shows in its light, and for who walks in it.
    onShown: (scenery: Scenery | undefined) => void;
    // Where someone is in the scene, on the page.
    visitor?: () => Point | undefined;
    random?: () => number;
    scene?: Scene;
    environment?: FrameEnvironment;
}

// Where the page has the picture now, read from it each time.
export class Site {
    readonly scene: Scene;
    // For who walks in it.
    readonly garden: Garden;
    readonly #options: SiteOptions;
    // It follows the page by itself.
    readonly #lowPage = matchMedia(LOW_PAGE);

    constructor(options: SiteOptions) {
        this.#options = options;
        this.scene = options.scene ?? HOUSE;
        this.garden = new Garden({
            scene: this.scene,
            page: (): Page => this.page,
            boxes: (): PageBox[] => this.boxes,
        });
    }

    get page(): Page {
        const { backdrop, ground } = this.#options;
        return pageSize(backdrop, ground, this.#lowPage.matches);
    }

    get view(): View {
        return viewOf(this.page, this.scene);
    }

    // The boxes by the road.
    get boxes(): PageBox[] {
        return this.#meters.map(([x = 0, y = 0, width = 0, height = 0]) => ({
            x,
            y,
            width,
            height,
        }));
    }

    // Where the text is, as x, y, width and height, one after the other.
    get quiet(): number[] {
        return quietOf(this.#options.texts, this.#frame);
    }

    // `onSize` is called at once, before the next paint, then each time the page or what the picture is drawn
    // around changes size, and `onDensity` each time the window comes to a sharper or a coarser screen. Returns
    // what ends it.
    watch({
        onSize,
        onDensity,
    }: {
        onSize: () => void;
        onDensity: () => void;
    }): () => void {
        const { backdrop, texts, meters } = this.#options;
        const sizes = new ResizeObserver(onSize);
        for (const element of [backdrop, ...texts, ...meters]) {
            sizes.observe(element);
        }
        const abort = new AbortController();
        // A query only knows the density it asks about: each change takes a new one.
        const follow = (): void => {
            matchMedia(
                `(resolution: ${String(devicePixelRatio)}dppx)`,
            ).addEventListener(
                'change',
                () => {
                    onDensity();
                    follow();
                },
                { once: true, signal: abort.signal },
            );
        };
        follow();
        return () => {
            sizes.disconnect();
            abort.abort();
        };
    }

    // The power line of the scene, over the picture on `canvas`.
    hangLine(
        canvas: HTMLCanvasElement,
        reducedMotion: boolean,
    ): PowerLine | undefined {
        const {
            board,
            texts,
            environment,
            clear = [],
            visitor = (): undefined => undefined,
            random = Math.random,
        } = this.#options;
        const { line } = this.scene;
        return (
            line &&
            new PowerLine({
                scene: this.scene,
                line,
                canvas,
                figures: [
                    ...(board?.querySelectorAll<HTMLElement>('[data-figure]') ??
                        []),
                ],
                words:
                    board?.querySelector<HTMLElement>('[data-birds]') ??
                    undefined,
                view: (): View => this.view,
                quiet: (): number[] => this.quiet,
                meters: (): Box[] => this.#meters.map(sidesOf),
                page: (): Taken[] => takenBy(texts, clear, this.#frame),
                visitor,
                reducedMotion,
                random,
                environment,
            })
        );
    }

    get #frame(): Element | null {
        return this.#options.backdrop.offsetParent;
    }

    get #meters(): number[][] {
        return this.#options.meters.map((meter) => boxOf(meter, this.#frame));
    }
}
