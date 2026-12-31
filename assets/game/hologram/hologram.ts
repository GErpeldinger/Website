import '../../styles/blocks/hologram.css';
import type { TimeOfDay } from '../../sky/schedule';
import { Clock } from '../clock/clock';
import type { Point } from '../events/game_events';
import { Frame } from '../frame/frame';
import { blend, looks, type Look } from '../projection/looks';
import { metersIn } from '../projection/meters';
import { joined, type Picture } from '../projection/pen';
import { project } from '../projection/project';
import type { View } from '../projection/view';
import { giveBack, openContext, type Lack } from './context';
import { Disturbance, knockOf } from './disturbance';
import { drawDrone, placeDrone } from './drone';
import type { Origin } from './line/course';
import type { PowerLine } from './line/line';
import { Projector } from './projector';
import { Site, type SiteOptions } from './site';
import { Squirrel } from './squirrel/squirrel';

export interface HologramOptions extends SiteOptions {
    time: TimeOfDay;
    reducedMotion: boolean;
    // The visitor asked for it, even drawn without a graphics card.
    anyway?: boolean;
    // The squirrel of the scene stops in sight, there on the page.
    onSquirrel?: (at: Point) => void;
    // Someone is in the scene, coming or going too: it stays away.
    occupied?: () => boolean;
}

// How long the picture takes to arrive and the light to turn, in ms.
const ARRIVAL = 1700;
const CALM_ARRIVAL = 350;
const TURN = 700;

// How much of what the page shows in the picture goes where the picture is wholly torn.
const FADE = 0.6;

// Twice as sharp as the page at most, and no more pixels than a 4K screen has.
const SHARPEST = 2;
const MOST_PIXELS = 3840 * 2160;

// The drone and what it projects behind the page. It draws while the picture arrives, while the
// light turns, after a blast and when the page changes size, and nothing in between.
export class Hologram {
    readonly #options: HologramOptions;
    readonly #site: Site;
    readonly #gl: WebGL2RenderingContext;
    readonly #canvas: HTMLCanvasElement;
    readonly #drone: SVGSVGElement;
    readonly #clock = new Clock();
    readonly #frame: Frame;
    readonly #unwatch: () => void;
    readonly #abort = new AbortController();
    readonly #squirrel: Squirrel | undefined;
    readonly #line: PowerLine | undefined;
    // None while the graphics context is lost.
    #projector: Projector | undefined;
    // The scene, as this kind of page shows it, and what the projector is loaded with: the scene and the
    // boxes by the road.
    #drawn: { kind: string; picture: Picture } | undefined;
    #loaded: string | undefined;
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
        this.#options = options;
        this.#site = new Site(options);
        this.#gl = gl;
        this.#canvas = canvas;
        this.#drone = drawDrone();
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
        this.#line = this.#site.hangLine(canvas, options.reducedMotion);
        this.#watchContext();
        // Its first call comes before the next paint: it draws the first frame.
        this.#unwatch = this.#site.watch({
            onSize: () => {
                this.place();
            },
            onDensity: () => {
                this.#draw();
            },
        });
        this.#arrive();
    }

    // Where the page has it now, which may have moved its content without changing size.
    place(): void {
        this.#site.garden.moved();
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
            this.#line?.scare();
            this.#disturbance.hit(
                this.#clock.now(),
                knockOf(this.#site.view, at, force),
            );
            this.#frame.wake();
        }
    }

    stop(): void {
        this.#frame.stop();
        this.#squirrel?.stop();
        this.#line?.stop();
        this.#unwatch();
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
        this.#options.onShown(this.#site.garden.scenery);
    }

    get #arrival(): number {
        return this.#options.reducedMotion ? CALM_ARRIVAL : ARRIVAL;
    }

    get #reveal(): number {
        const since = this.#clock.now() - this.#appeared;
        return Math.min(1, since / this.#arrival);
    }

    // From 0 to 1, how far the light has turned. At once under reduced motion.
    get #turning(): number {
        const since = this.#clock.now() - this.#turned;
        return this.#options.reducedMotion ? 1 : Math.min(1, since / TURN);
    }

    get #look(): Look {
        return blend(this.#from, this.#to, this.#turning);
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
        const { time, reducedMotion, ...options } = this.#options;
        const { scene } = this.#site;
        const habitat = scene.life?.squirrel;
        if (!habitat || reducedMotion) {
            return undefined;
        }
        const squirrel = new Squirrel({
            scene,
            habitat,
            canvas: this.#canvas,
            view: (): View => this.#site.view,
            quiet: (): number[] => this.#site.quiet,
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

    #draw(): void {
        if (!this.#projector) {
            return;
        }
        const { backdrop, board, reducedMotion } = this.#options;
        const { view, scene, quiet } = this.#site;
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
            camera: scene.camera,
            look: this.#look,
            quiet,
            reveal: this.#reveal,
            calm: reducedMotion,
            pixels,
            tear,
        });
    }

    // The scene only changes with the kind of page. The boxes are placed in its pixels, so with its size too.
    #load(projector: Projector, view: View): void {
        const { density, narrow } = view;
        const { scene, boxes } = this.#site;
        const kind = `${String(density)} ${String(narrow)}`;
        const objects = metersIn(scene, view, boxes);
        const key = JSON.stringify([kind, objects]);
        if (key === this.#loaded) {
            return;
        }
        this.#loaded = key;
        if (this.#drawn?.kind !== kind) {
            const picture = project(scene, { density, narrow });
            this.#drawn = { kind, picture };
        }
        const meters = { ...scene, objects };
        projector.load(
            joined(this.#drawn.picture, project(meters, { density, narrow })),
        );
    }

    // Setting the size of a canvas clears it, even to the same.
    #fit(view: View, pixels: number, sway: { x: number; y: number }): void {
        const { width, height } = view;
        const canvas = this.#canvas;
        const wide = Math.round(width * pixels);
        const high = Math.round(height * pixels);
        if (canvas.width !== wide || canvas.height !== high) {
            canvas.width = wide;
            canvas.height = high;
        }
        placeDrone(this.#drone, view, sway);
    }
}

// What is missing without WebGL2 or a graphics card (context.ts). Throws if the driver refuses the
// shaders.
export const startHologram = (options: HologramOptions): Hologram | Lack => {
    const canvas = document.createElement('canvas');
    const gl = openContext(canvas, options.anyway);
    if (typeof gl === 'string') {
        return gl;
    }
    try {
        return new Hologram(options, canvas, gl);
    } catch (error) {
        giveBack(gl);
        throw error;
    }
};
