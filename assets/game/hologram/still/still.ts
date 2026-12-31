import '../../../styles/blocks/hologram.css';
import type { TimeOfDay } from '../../../sky/schedule';
import { inSlices } from '../../frame/slices';
import { looks } from '../../projection/looks';
import { metersIn } from '../../projection/meters';
import type { Picture } from '../../projection/pen';
import { paint } from '../../projection/pixels/paint';
import type { Plate } from '../../projection/pixels/plate';
import { project, projecting } from '../../projection/project';
import type { View } from '../../projection/view';
import { drawDrone, placeDrone } from '../drone';
import type { Origin } from '../line/course';
import type { PowerLine } from '../line/line';
import { Site, type SiteOptions } from '../site';

export interface StillOptions extends SiteOptions {
    time: TimeOfDay;
}

// Twice as sharp as the page at most, and no more pixels than a desktop's screen has: the time goes with them.
const SHARPEST = 2;
const MOST_PIXELS = 1920 * 1080;

// A page that changes size changes it again at once: the picture is painted when that is over, in ms.
const SETTLE = 160;

const pixelsFor = ({ width, ground }: View): number =>
    Math.min(
        SHARPEST,
        devicePixelRatio,
        Math.sqrt(MOST_PIXELS / (width * ground)),
    );

// The hologram for who can't have it: the same scene at the same place, painted once by the processor, and again
// when the page changes size or its sky changes. Nothing in it moves. What stands on its power line does what it
// does under reduced motion.
export class Still {
    readonly #options: StillOptions;
    readonly #site: Site;
    readonly #canvas: HTMLCanvasElement;
    readonly #pen: CanvasRenderingContext2D;
    readonly #drone = drawDrone();
    readonly #line: PowerLine | undefined;
    readonly #unwatch: () => void;
    #time: TimeOfDay;
    // The scene, as this kind of page shows it.
    #drawn: { kind: string; pictures: Picture[] } | undefined;
    // What was painted last, or is being.
    #painted: string | undefined;
    #drop: (() => void) | undefined;
    #isShown = false;

    constructor(
        options: StillOptions,
        canvas: HTMLCanvasElement,
        pen: CanvasRenderingContext2D,
    ) {
        this.#options = options;
        this.#time = options.time;
        this.#canvas = canvas;
        this.#pen = pen;
        canvas.className = 'still';
        this.#site = new Site(options);
        this.#line = this.#site.hangLine(canvas, true);
        // Its first call comes before the next paint.
        this.#unwatch = this.#site.watch({
            onSize: () => {
                this.place();
            },
            onDensity: () => {
                this.#paint();
            },
        });
    }

    // Where the page has it now, which may have moved its content without changing size.
    place(): void {
        this.#site.garden.moved();
        placeDrone(this.#drone, this.#site.view, { x: 0, y: 0 });
        this.#line?.place();
        this.#paint();
    }

    // The light of another time of day.
    turn(time: TimeOfDay): void {
        this.#time = time;
        this.#paint();
    }

    // How many visitors are online, or null while nobody knows.
    gather(online: number | null): void {
        this.#line?.gather(online);
    }

    // A count moved: the figures of that name show, or all of them.
    jolt(from: Origin, names?: readonly string[]): void {
        this.#line?.jolt(from, names);
    }

    stop(): void {
        this.#drop?.();
        this.#unwatch();
        this.#line?.stop();
        this.#canvas.remove();
        this.#drone.remove();
        if (this.#isShown) {
            this.#options.onShown(undefined);
        }
    }

    #paint(): void {
        const { view, boxes, quiet } = this.#site;
        const key = JSON.stringify([
            view,
            boxes,
            quiet,
            this.#time,
            devicePixelRatio,
        ]);
        if (key === this.#painted) {
            return;
        }
        this.#painted = key;
        this.#drop?.();
        this.#drop = inSlices(
            this.#work(),
            (plate) => {
                this.#show(plate);
            },
            {
                wait: this.#isShown ? SETTLE : 0,
                environment: this.#options.environment,
            },
        );
    }

    // The scene object by object, then its picture.
    *#work(): Generator<void, Plate> {
        const { view, boxes, quiet, scene } = this.#site;
        const { density, narrow } = view;
        const kind = `${String(density)} ${String(narrow)}`;
        if (this.#drawn?.kind !== kind) {
            const pictures: Picture[] = [];
            for (const object of scene.objects) {
                const alone = { ...scene, objects: [object] };
                pictures.push(yield* projecting(alone, view));
                yield;
            }
            this.#drawn = { kind, pictures };
        }
        const objects = metersIn(scene, view, boxes);
        const meters = project({ ...scene, objects }, view);
        const plate = yield* paint([...this.#drawn.pictures, meters], {
            view,
            camera: scene.camera,
            look: looks[this.#time],
            quiet,
            pixels: pixelsFor(view),
        });
        yield* this.#site.garden.prepare();
        return plate;
    }

    #show({ bytes, wide, high, pixels }: Plate): void {
        const canvas = this.#canvas;
        canvas.width = wide;
        canvas.height = high;
        canvas.style.width = `${String(wide / pixels)}px`;
        canvas.style.height = `${String(high / pixels)}px`;
        this.#pen.putImageData(new ImageData(bytes, wide, high), 0, 0);
        if (!this.#isShown) {
            this.#isShown = true;
            const { backdrop, onShown } = this.#options;
            backdrop.append(canvas, this.#drone);
            onShown(this.#site.garden.scenery);
            this.#line?.arrive();
        }
    }
}

// Nothing where the browser gives no pen.
export const startStill = (options: StillOptions): Still | undefined => {
    const canvas = document.createElement('canvas');
    const pen = canvas.getContext('2d');
    return pen ? new Still(options, canvas, pen) : undefined;
};
