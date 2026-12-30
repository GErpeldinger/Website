import { Clock } from '../../clock/clock';
import type { Point } from '../../events/game_events';
import { Frame, type FrameEnvironment } from '../../frame/frame';
import type { Line, Scene } from '../../projection/scene';
import { steps } from '../../projection/vector';
import type { View } from '../../projection/view';
import { quietAt } from '../page_text';
import {
    courseOf,
    litAt,
    passesAt,
    placeOn,
    seatsOf,
    stationsOf,
    type Course,
    type Origin,
} from './course';
import data from './line.json';
import { drawSpark, type Inks, type Lit } from './spark';

export interface LineOptions {
    scene: Scene;
    line: Line;
    // It is drawn right over the picture.
    canvas: HTMLCanvasElement;
    // The page's own figures, by their name (`data-figure`): the line places them, and shows them.
    figures: readonly HTMLElement[];
    // Where the scene is on the page, the text that the picture dims behind, and the top of the boxes at
    // the foot of the pole.
    view: () => View;
    quiet: () => readonly number[];
    foot: () => number;
    reducedMotion: boolean;
    random: () => number;
    environment: FrameEnvironment | undefined;
}

interface Jolt {
    from: Origin;
    since: number;
}

interface Station {
    figure: HTMLElement;
    far: number;
}

const WHITE = '#ffffff';
// What a jolt's glow needs around the wire, in px.
const ROOM = 12;
const SHARPEST = 2;
// About what a laptop's screen holds twice as sharp: a larger page is drawn less so.
const MOST_PIXELS = 4e6;

// The power line of the picture, for what moves on it: the jolts, that light the figures of the page as they
// pass. It has a canvas of its own over the picture, which is not drawn again for it, and its loop only
// runs while there is something to move.
export class PowerLine {
    readonly #options: LineOptions;
    readonly #clock = new Clock();
    readonly #frame: Frame;
    readonly #element = document.createElement('canvas');
    readonly #pen: CanvasRenderingContext2D | null;
    readonly #inks: Inks;
    #course: Course;
    #stations: Station[] = [];
    #quiet: readonly number[] = [];
    #least = 0;
    #jolts: Jolt[] = [];
    // What puts out each figure that shows.
    readonly #hides = new Map<HTMLElement, () => void>();
    // The canvas: its top on the page, and its pixels in one of the page.
    #top = 0;
    #pixels = 1;

    constructor(options: LineOptions) {
        const { scene, line, environment } = options;
        this.#options = options;
        this.#element.className = 'power-line';
        this.#element.ariaHidden = 'true';
        this.#pen = this.#element.getContext('2d');
        const inkOf = (name: string): string =>
            scene.colors[name]?.light ?? WHITE;
        this.#inks = { glow: inkOf(line.glow), core: inkOf(line.core) };
        this.#frame = new Frame({
            clock: this.#clock,
            environment,
            onFrame: (): void => {
                this.#draw();
            },
            idle: (): boolean => this.#jolts.length === 0,
        });
        this.#course = this.#place();
    }

    // The page has moved it.
    place(): void {
        this.#course = this.#place();
        this.#draw();
    }

    // Current runs along the wire, and each of these figures shows as it passes: all of them unless it is
    // told which. Under reduced motion they only show.
    jolt(from: Origin, names?: readonly string[]): void {
        const { reducedMotion, canvas } = this.#options;
        if (!canvas.parentElement) {
            return;
        }
        const since = reducedMotion ? 0 : this.#run(from);
        for (const { figure, far } of this.#stations) {
            if (names?.includes(String(figure.dataset.figure)) ?? true) {
                const passes = reducedMotion
                    ? 0
                    : passesAt(this.#course, from, far);
                this.#clock.after(Math.max(0, passes - since), () => {
                    this.#light(figure);
                });
            }
        }
        this.#frame.wake();
    }

    // The picture is gone: nothing runs on it any more.
    vanish(): void {
        this.#jolts = [];
        this.#element.remove();
        for (const { figure } of this.#stations) {
            this.#hides.get(figure)?.();
            delete figure.dataset.shown;
        }
    }

    stop(): void {
        this.vanish();
        this.#frame.stop();
    }

    // How long ago the jolt that runs from there left. One that follows another at once is the same.
    #run(from: Origin): number {
        const now = this.#clock.now();
        const last = this.#jolts.find(
            (each) => each.from === from && now - each.since < data.jolt.merge,
        );
        if (last) {
            return now - last.since;
        }
        this.#jolts.push({ from, since: now });
        return 0;
    }

    // Nothing shows once the picture is gone.
    #light(figure: HTMLElement): void {
        if (!this.#options.canvas.parentElement) {
            return;
        }
        this.#hides.get(figure)?.();
        figure.dataset.shown = 'true';
        this.#hides.set(
            figure,
            this.#clock.after(data.figure.stays, () => {
                delete figure.dataset.shown;
            }),
        );
    }

    #place(): Course {
        const { scene, line, figures, foot, quiet } = this.#options;
        const view = this.#options.view();
        const course = courseOf(scene, line, view, foot());
        const seats = seatsOf(scene, line, view);
        const stations = stationsOf(course, seats, figures.length, view);
        this.#stations = figures.map((figure, i) => {
            const { x = 0, y = 0, far = 0 } = stations[i] ?? {};
            figure.style.transform = `translate(${String(x)}px, ${String(y)}px) translate(-50%, -100%)`;
            return { figure, far };
        });
        this.#quiet = quiet();
        this.#least = view.quiet;
        this.#fit(course, view.width);
        return course;
    }

    // The canvas takes the width of the page, from over the wire down to the foot of the pole.
    #fit({ points }: Course, width: number): void {
        const ys = points.map(({ y }) => y);
        const top = Math.floor(Math.min(...ys) - ROOM);
        const height = Math.ceil(Math.max(...ys) + ROOM) - top;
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

    #draw(): void {
        const pen = this.#pen;
        const element = this.#element;
        const now = this.#clock.now();
        const lit = this.#jolts.map(({ from, since }) =>
            litAt(this.#course, from, now - since),
        );
        this.#jolts = this.#jolts.filter((_, i) => lit[i]);
        if (!pen || this.#jolts.length === 0) {
            element.remove();
            return;
        }
        if (!element.parentElement) {
            this.#options.canvas.after(element);
        }
        pen.clearRect(0, 0, element.width, element.height);
        for (const way of lit) {
            if (way) {
                drawSpark(pen, this.#pointsOf(way), this.#inks, {
                    pixels: this.#pixels,
                    random: this.#options.random,
                });
            }
        }
    }

    #pointsOf([tail, head]: readonly [number, number]): Lit[] {
        const way = Math.sign(head - tail);
        const { every } = data.jolt;
        const parts = [...steps(0, Math.abs(head - tail), every)];
        return parts.map((far) => {
            const at = placeOn(this.#course, tail + way * far);
            return {
                ...this.#onCanvas(at),
                light: quietAt(this.#quiet, this.#least, at),
            };
        });
    }

    #onCanvas({ x, y }: Point): Point {
        return { x: x * this.#pixels, y: (y - this.#top) * this.#pixels };
    }
}
