import '../../styles/blocks/hologram.css';
import type { TimeOfDay } from '../../sky/schedule';
import { Clock } from '../clock/clock';
import type { Point } from '../events/game_events';
import { Frame, type FrameEnvironment } from '../frame/frame';
import { pageSize } from '../page/page_size';
import { HOUSE } from '../projection/house';
import { blend, looks, type Look } from '../projection/looks';
import { metersIn, type PageBox } from '../projection/meters';
import { joined, type Picture } from '../projection/pen';
import { placeIn, placesOf } from '../projection/places';
import { roofsIn } from '../projection/roofs';
import { project } from '../projection/project';
import type { Scenery } from '../ports/scenery';
import type { Scene } from '../projection/scene';
import { inHisOwn, scaleOn } from '../projection/stature';
import { LOW_PAGE, viewOf, type Page, type View } from '../projection/view';
import { Disturbance, knockOf } from './disturbance';
import art from './drone.svg?raw';
import type { Origin } from './line/course';
import { PowerLine } from './line/line';
import type { Taken } from './line/room';
import { boxOf, placeOf, quietOf } from './page_text';
import { Projector } from './projector';
import { Squirrel } from './squirrel/squirrel';

export interface HologramOptions {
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
    time: TimeOfDay;
    reducedMotion: boolean;
    // Told each time the picture comes, with the places it shows, or goes, with nothing: for what the
    // page shows in its light, and for who walks in it.
    onShown: (scenery: Scenery | undefined) => void;
    // The squirrel of the scene stops in sight, there on the page.
    onSquirrel?: (at: Point) => void;
    // Someone is in the scene, coming or going too: it stays away.
    occupied?: () => boolean;
    random?: () => number;
    scene?: Scene;
    environment?: FrameEnvironment;
}

// How long the picture takes to arrive and the light to turn, in ms.
const ARRIVAL = 1700;
const CALM_ARRIVAL = 350;
const TURN = 700;

// How much of what the page shows in the picture goes where the picture is wholly torn.
const FADE = 0.6;

// How far the drone leans as it sways, in degrees for each pixel.
const LEAN = 0.4;

// Who climbs in the picture is this big on the road, in his own px, and goes this far.
const CLIMBER = {
    wide: 40,
    high: 70,
    hop: 140,
    leap: { up: 140, across: 140, reach: 79 },
};

// Twice as sharp as the page at most, and no more pixels than a 4K screen has.
const SHARPEST = 2;
const MOST_PIXELS = 3840 * 2160;

// A page keeps a few contexts at most: this one is free now, not when it is collected.
const giveBack = (gl: WebGL2RenderingContext): void => {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
};

// The drone and what it projects behind the page. It draws while the picture arrives, while the
// light turns, after a blast and when the page changes size, and nothing in between.
export class Hologram {
    readonly #options: HologramOptions;
    readonly #scene: Scene;
    readonly #gl: WebGL2RenderingContext;
    readonly #canvas: HTMLCanvasElement;
    readonly #drone: SVGSVGElement;
    readonly #clock = new Clock();
    readonly #frame: Frame;
    readonly #sizes: ResizeObserver;
    readonly #abort = new AbortController();
    // It follows the page by itself.
    readonly #lowPage = matchMedia(LOW_PAGE);
    readonly #squirrel: Squirrel | undefined;
    readonly #line: PowerLine | undefined;
    // None while the graphics context is lost.
    #projector: Projector | undefined;
    // The scene, as this kind of page shows it, and what the projector is loaded with: the scene and the
    // boxes by the road.
    #drawn: { kind: string; picture: Picture } | undefined;
    #loaded: string | undefined;
    #climbed: { key: string; roofs: Scenery['roofs'] } | undefined;
    #appeared = 0;
    // For a picture that is lost before it is whole.
    #cancelArrival: (() => void) | undefined;
    #turned = 0;
    #disturbance = new Disturbance();
    #from: Look;
    #to: Look;

    constructor(
        options: HologramOptions,
        canvas: HTMLCanvasElement,
        gl: WebGL2RenderingContext,
    ) {
        const template = document.createElement('template');
        template.innerHTML = art;
        this.#options = options;
        this.#scene = options.scene ?? HOUSE;
        this.#gl = gl;
        this.#canvas = canvas;
        this.#drone = template.content.firstElementChild as SVGSVGElement;
        this.#from = looks[options.time];
        this.#to = this.#from;
        this.#projector = new Projector(gl);
        this.#frame = new Frame({
            clock: this.#clock,
            environment: options.environment,
            onFrame: (): void => {
                this.#draw();
            },
            idle: (): boolean => this.#settled,
        });
        canvas.className = 'hologram';
        options.backdrop.append(canvas, this.#drone);
        this.#squirrel = this.#bringLife();
        this.#line = this.#hangLine();
        this.#watchContext();
        this.#watchDensity();
        // Its first call comes before the next paint: it draws the first frame.
        this.#sizes = new ResizeObserver(() => {
            this.place();
        });
        this.#sizes.observe(options.backdrop);
        for (const element of [...options.texts, ...options.meters]) {
            this.#sizes.observe(element);
        }
        this.#arrive();
    }

    // Where the page has it now, which may have moved its content without changing size.
    place(): void {
        this.#squirrel?.vanish();
        this.#draw();
        this.#line?.place();
    }

    // The light of another time of day.
    turn(time: TimeOfDay): void {
        this.#from = this.#look;
        this.#to = looks[time];
        if (this.#squirrel) {
            this.#squirrel.asleep = time === 'night';
        }
        this.#turned = this.#clock.now();
        this.#frame.wake();
    }

    // A count moved: current runs along the line, and the figures of that name show. All of them unless it
    // is told which.
    jolt(from: Origin, names?: readonly string[]): void {
        this.#line?.jolt(from, names);
    }

    // How many visitors are online, or null while nobody knows.
    gather(online: number | null): void {
        this.#line?.gather(online);
    }

    // The squirrel comes out now, if it may.
    callSquirrel(run?: string): void {
        this.#squirrel?.come(run);
    }

    // Someone comes into the scene, or has left it.
    visited(here: boolean): void {
        if (this.#squirrel) {
            this.#squirrel.shy = here;
        }
    }

    // Something shakes the air at this point of the page, a bomb with a force of 1: the picture tears and
    // the drone sways.
    disturb(at: Readonly<{ x: number; y: number }>, force = 1): void {
        if (this.#projector && !this.#options.reducedMotion) {
            this.#squirrel?.scare();
            this.#disturbance.hit(
                this.#clock.now(),
                knockOf(this.#view, at, force),
            );
            this.#frame.wake();
        }
    }

    stop(): void {
        this.#frame.stop();
        this.#squirrel?.stop();
        this.#line?.stop();
        this.#sizes.disconnect();
        this.#abort.abort();
        if (this.#projector) {
            this.#remove();
        }
        giveBack(this.#gl);
    }

    // It is on the page, from nothing. Once it is whole, the figures show for the first time.
    #arrive(): void {
        this.#appeared = this.#clock.now();
        this.#cancelArrival = this.#clock.after(this.#arrival, () => {
            this.#line?.arrive();
        });
        this.#frame.wake();
        this.#options.onShown(this.#scenery);
    }

    get #arrival(): number {
        return this.#options.reducedMotion ? CALM_ARRIVAL : ARRIVAL;
    }

    get #reveal(): number {
        const since = this.#clock.now() - this.#appeared;
        return Math.min(1, since / this.#arrival);
    }

    get #boxes(): PageBox[] {
        const { backdrop, meters } = this.#options;
        const { offsetParent } = backdrop;
        return meters.map((meter) => {
            const [x = 0, y = 0, width = 0, height = 0] = boxOf(
                meter,
                offsetParent,
            );
            return { x, y, width, height };
        });
    }

    // What the page has that the power line keeps clear of.
    get #taken(): Taken[] {
        const { backdrop, texts, clear = [] } = this.#options;
        const { offsetParent } = backdrop;
        const taken = (box: readonly number[], opens: number): Taken => {
            const [left = 0, top = 0, width = 0, height = 0] = box;
            return {
                left,
                top,
                right: left + width,
                bottom: top + height,
                opens,
            };
        };
        return [
            ...texts.map((text) => taken(boxOf(text, offsetParent), 0)),
            ...clear.map((element) =>
                taken(
                    placeOf(element, offsetParent),
                    Number(element.dataset.clear),
                ),
            ),
        ];
    }

    // From 0 to 1, how far the light has turned. At once under reduced motion.
    get #turning(): number {
        const since = this.#clock.now() - this.#turned;
        return this.#options.reducedMotion ? 1 : Math.min(1, since / TURN);
    }

    get #look(): Look {
        return blend(this.#from, this.#to, this.#turning);
    }

    get #page(): Page {
        const { backdrop, ground } = this.#options;
        return pageSize(backdrop, ground, this.#lowPage.matches);
    }

    get #view(): View {
        return viewOf(this.#page, this.#scene);
    }

    // Its places follow the page: each is computed when asked for, from the view the picture is drawn in, as he
    // sees it.
    get #scenery(): Scenery {
        const scale = (): number => scaleOn(this.#page);
        const view = (): View => inHisOwn(this.#view, scale());
        const roofs = (): Scenery['roofs'] => this.#roofs(view());
        return {
            names: placesOf(this.#scene),
            get scale(): number {
                return scale();
            },
            get roofs(): Scenery['roofs'] {
                return roofs();
            },
            place: (name, height) => placeIn(this.#scene, view(), name, height),
        };
    }

    // Asked at each frame while he is there, they only change with the page's size.
    #roofs(view: View): Scenery['roofs'] {
        const key = JSON.stringify(view);
        if (this.#climbed?.key !== key) {
            const { center, horizon, focal } = view;
            const eye = { center, horizon, focal };
            const roofs = { eye, all: roofsIn(this.#scene, view, CLIMBER) };
            this.#climbed = { key, roofs };
        }
        return this.#climbed.roofs;
    }

    get #settled(): boolean {
        return (
            !this.#projector ||
            (Math.min(this.#reveal, this.#turning) === 1 &&
                this.#disturbance.isOver(this.#clock.now()))
        );
    }

    // What lives in the scene. It moves, so there is none under reduced motion.
    #bringLife(): Squirrel | undefined {
        const { backdrop, texts, time, reducedMotion, ...options } =
            this.#options;
        const habitat = this.#scene.life?.squirrel;
        if (!habitat || reducedMotion) {
            return undefined;
        }
        const squirrel = new Squirrel({
            scene: this.#scene,
            habitat,
            canvas: this.#canvas,
            view: (): View => this.#view,
            quiet: (): number[] => quietOf(texts, backdrop.offsetParent),
            tear: (): number => this.#disturbance.tear(this.#clock.now())[0],
            occupied: options.occupied ?? ((): boolean => false),
            random: options.random ?? Math.random,
            environment: options.environment,
            onSeen: (at): void => {
                options.onSquirrel?.(at);
            },
        });
        squirrel.asleep = time === 'night';
        return squirrel;
    }

    #hangLine(): PowerLine | undefined {
        const { board, texts, backdrop, reducedMotion, environment } =
            this.#options;
        const { line } = this.#scene;
        return (
            line &&
            new PowerLine({
                scene: this.#scene,
                line,
                canvas: this.#canvas,
                figures: [
                    ...(board?.querySelectorAll<HTMLElement>('[data-figure]') ??
                        []),
                ],
                words:
                    board?.querySelector<HTMLElement>('[data-birds]') ??
                    undefined,
                view: (): View => this.#view,
                quiet: (): number[] => quietOf(texts, backdrop.offsetParent),
                foot: (): number =>
                    Math.min(Infinity, ...this.#boxes.map(({ y }) => y)),
                page: (): Taken[] => this.#taken,
                reducedMotion,
                random: this.#options.random ?? Math.random,
                environment,
            })
        );
    }

    #remove(): void {
        this.#cancelArrival?.();
        this.#squirrel?.vanish();
        this.#line?.vanish();
        this.#canvas.remove();
        this.#drone.remove();
        this.#options.onShown(undefined);
    }

    // A phone takes the context of a page in the background: the page goes on without the hologram,
    // which comes back, from nothing, with the context.
    #watchContext(): void {
        const { signal } = this.#abort;
        this.#canvas.addEventListener(
            'webglcontextlost',
            (event) => {
                // Without this, it never comes back.
                event.preventDefault();
                this.#projector = undefined;
                this.#remove();
            },
            { signal },
        );
        this.#canvas.addEventListener(
            'webglcontextrestored',
            () => {
                try {
                    this.#projector = new Projector(this.#gl);
                } catch (error) {
                    // The driver took the shaders once, and refuses them now.
                    console.warn(error);
                    return;
                }
                this.#loaded = undefined;
                this.#disturbance = new Disturbance();
                this.#options.backdrop.append(this.#canvas, this.#drone);
                this.#arrive();
            },
            { signal },
        );
    }

    // The page keeps its size when its window moves to a sharper screen.
    #watchDensity(): void {
        const { signal } = this.#abort;
        matchMedia(
            `(resolution: ${String(devicePixelRatio)}dppx)`,
        ).addEventListener(
            'change',
            () => {
                this.#draw();
                this.#watchDensity();
            },
            { once: true, signal },
        );
    }

    #draw(): void {
        if (!this.#projector) {
            return;
        }
        const { backdrop, board, texts, reducedMotion } = this.#options;
        const view = this.#view;
        const now = this.#clock.now();
        const sway = this.#disturbance.sway(now);
        const tear = this.#disturbance.tear(now);
        for (const element of [backdrop, board]) {
            element?.style.setProperty('--light', String(1 - FADE * tear[0]));
        }
        const pixels = Math.min(
            SHARPEST,
            devicePixelRatio,
            Math.sqrt(MOST_PIXELS / (view.width * view.height)),
        );
        this.#load(this.#projector, view);
        this.#fit(view, pixels, sway);
        const [x, y] = view.lens;
        this.#projector.draw({
            // The light comes from the drone, wherever it is.
            view: { ...view, lens: [x + sway.x, y + sway.y] },
            camera: this.#scene.camera,
            look: this.#look,
            quiet: quietOf(texts, backdrop.offsetParent),
            reveal: this.#reveal,
            calm: reducedMotion,
            pixels,
            tear,
        });
    }

    // The scene only changes with the kind of page. The boxes are placed in its pixels, so with its size too.
    #load(projector: Projector, view: View): void {
        const { density, narrow } = view;
        const kind = `${String(density)} ${String(narrow)}`;
        const objects = metersIn(this.#scene, view, this.#boxes);
        const key = JSON.stringify([kind, objects]);
        if (key === this.#loaded) {
            return;
        }
        this.#loaded = key;
        if (this.#drawn?.kind !== kind) {
            const picture = project(this.#scene, { density, narrow });
            this.#drawn = { kind, picture };
        }
        const meters = { ...this.#scene, objects };
        projector.load(
            joined(this.#drawn.picture, project(meters, { density, narrow })),
        );
    }

    // Setting the size of a canvas clears it, even to the same.
    #fit(
        { width, height, drone }: View,
        pixels: number,
        sway: { x: number; y: number },
    ): void {
        const canvas = this.#canvas;
        const wide = Math.round(width * pixels);
        const high = Math.round(height * pixels);
        if (canvas.width !== wide || canvas.height !== high) {
            canvas.width = wide;
            canvas.height = high;
        }
        const { style } = this.#drone;
        style.width = `${String(drone.size)}px`;
        const left = drone.x - drone.size / 2 + sway.x;
        const top = drone.y - drone.size * 0.3 + sway.y;
        // It leans the way it goes.
        style.transform = `translate(${String(left)}px, ${String(top)}px) rotate(${String(sway.x * LEAN)}deg)`;
    }
}

// Nothing without WebGL2: the page is complete without the hologram. Throws if the driver refuses the
// shaders.
export const startHologram = (
    options: HologramOptions,
): Hologram | undefined => {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', {
        antialias: false,
        powerPreference: 'low-power',
    });
    if (!gl) {
        return undefined;
    }
    try {
        return new Hologram(options, canvas, gl);
    } catch (error) {
        giveBack(gl);
        throw error;
    }
};
