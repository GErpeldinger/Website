import '../../styles/blocks/hologram.css';
import type { TimeOfDay } from '../../sky/schedule';
import { Clock } from '../clock/clock';
import type { Point } from '../events/game_events';
import { Frame, type FrameEnvironment } from '../frame/frame';
import { safeSides } from '../page/safe_area';
import { HOUSE } from '../projection/house';
import { blend, looks, type Look } from '../projection/looks';
import { placeIn, placesOf } from '../projection/places';
import { roofsIn } from '../projection/roofs';
import { project } from '../projection/project';
import type { Scenery } from '../ports/scenery';
import type { Scene } from '../projection/scene';
import { LOW_PAGE, viewOf, type View } from '../projection/view';
import { Disturbance, knockOf } from './disturbance';
import art from './drone.svg?raw';
import { quietOf } from './page_text';
import { Projector } from './projector';
import { Squirrel } from './squirrel/squirrel';

export interface HologramOptions {
    // The slot behind the content, and the strip that the picture stops at.
    backdrop: HTMLElement;
    ground: HTMLElement;
    // The text that the picture dims behind.
    texts: readonly HTMLElement[];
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

// How far the drone leans as it sways, in degrees for each pixel.
const LEAN = 0.4;

// Who climbs in the picture is this big on the road, in px.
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
    // None while the graphics context is lost.
    #projector: Projector | undefined;
    // What the projector is loaded with: the scene, as this kind of page shows it.
    #loaded: string | undefined;
    #climbed: { key: string; roofs: Scenery['roofs'] } | undefined;
    #appeared = 0;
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
        this.#watchContext();
        this.#watchDensity();
        // Its first call comes before the next paint: it draws the first frame.
        this.#sizes = new ResizeObserver(() => {
            this.place();
        });
        this.#sizes.observe(options.backdrop);
        for (const text of options.texts) {
            this.#sizes.observe(text);
        }
        this.#frame.wake();
        options.onShown(this.#scenery);
    }

    // Where the page has it now, which may have moved its content without changing size.
    place(): void {
        this.#squirrel?.vanish();
        this.#draw();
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
        this.#sizes.disconnect();
        this.#abort.abort();
        if (this.#projector) {
            this.#remove();
        }
        giveBack(this.#gl);
    }

    get #reveal(): number {
        const { reducedMotion } = this.#options;
        const since = this.#clock.now() - this.#appeared;
        return Math.min(1, since / (reducedMotion ? CALM_ARRIVAL : ARRIVAL));
    }

    // From 0 to 1, how far the light has turned. At once under reduced motion.
    get #turning(): number {
        const since = this.#clock.now() - this.#turned;
        return this.#options.reducedMotion ? 1 : Math.min(1, since / TURN);
    }

    get #look(): Look {
        return blend(this.#from, this.#to, this.#turning);
    }

    get #view(): View {
        const { backdrop, ground } = this.#options;
        const { offsetWidth: width, offsetHeight: height } = backdrop;
        return viewOf(
            {
                width,
                height,
                ground: ground.offsetTop,
                low: this.#lowPage.matches ? safeSides() : undefined,
            },
            this.#scene,
        );
    }

    // Its places follow the page: each is computed when asked for, from the view the picture is drawn in.
    get #scenery(): Scenery {
        const roofs = (): Scenery['roofs'] => this.#roofs(this.#view);
        return {
            names: placesOf(this.#scene),
            get roofs(): Scenery['roofs'] {
                return roofs();
            },
            place: (name, height) =>
                placeIn(this.#scene, this.#view, name, height),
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

    #remove(): void {
        this.#squirrel?.vanish();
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
                this.#appeared = this.#clock.now();
                this.#options.backdrop.append(this.#canvas, this.#drone);
                this.#frame.wake();
                this.#options.onShown(this.#scenery);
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
        const { backdrop, texts, reducedMotion } = this.#options;
        const view = this.#view;
        const now = this.#clock.now();
        const sway = this.#disturbance.sway(now);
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
            tear: this.#disturbance.tear(now),
        });
    }

    #load(projector: Projector, { density, narrow }: View): void {
        const kind = `${String(density)} ${String(narrow)}`;
        if (kind !== this.#loaded) {
            this.#loaded = kind;
            projector.load(project(this.#scene, { density, narrow }));
        }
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
