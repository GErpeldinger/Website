import { Clock } from '../../clock/clock';
import type { Point } from '../../events/game_events';
import { Frame, type FrameEnvironment } from '../../frame/frame';
import type { Line, Scene } from '../../projection/scene';
import { steps } from '../../projection/vector';
import type { View } from '../../projection/view';
import { quietAt } from '../page_text';
import { Birds } from './birds';
import {
    courseOf,
    farAt,
    litAt,
    passesAt,
    placeOn,
    type Course,
    type Origin,
} from './course';
import { Flock, type Sky } from './flock';
import data from './line.json';
import { Layer } from './layer';
import { beyondOf, perchesOf } from './perches';
import {
    aroundBirds,
    clearSeats,
    stationsOf,
    topOfWords,
    type Station,
} from './places';
import { widened, type Box, type Taken } from './room';
import { drawSpark, type Inks, type Lit } from './spark';
import { drawSwallow, type Plumage, type Swallow } from './swallow';
import type { Seat } from './trips';

export interface LineOptions {
    scene: Scene;
    line: Line;
    // It is drawn right over the picture.
    canvas: HTMLCanvasElement;
    // The page's own figures, by their name (`data-figure`): the line places them, and shows them.
    figures: readonly HTMLElement[];
    // What says how many birds there are: the line keeps it over them.
    words: HTMLElement | undefined;
    // Where the scene is on the page, the text that the picture dims behind, and the boxes at the foot of the
    // pole.
    view: () => View;
    quiet: () => readonly number[];
    meters: () => readonly Box[];
    // What the page has that nothing of the line may be behind.
    page: () => readonly Taken[];
    // Where someone is in the scene, on the page: the birds keep away from him.
    visitor: () => Point | undefined;
    reducedMotion: boolean;
    random: () => number;
    environment: FrameEnvironment | undefined;
}

interface Jolt {
    from: Origin;
    since: number;
}

interface Hold extends Seat {
    // How far along the way of a jolt it is.
    far: number;
}

const WHITE = '#ffffff';
// What a jolt's glow needs around the wire, in px.
const ROOM = 12;

// The power line of the picture, for what lives on it: the jolts, that light the figures of the page as they
// pass, and a bird for each visitor online. It has a canvas of its own over the picture, which is not
// drawn again for it, and its loop only runs while there is something to move.
export class PowerLine {
    readonly #options: LineOptions;
    readonly #clock = new Clock();
    readonly #frame: Frame;
    readonly #layer = new Layer();
    readonly #inks: Inks;
    readonly #plumage: Plumage;
    readonly #birds: Birds;
    readonly #flock: Flock;
    #course: Course;
    #stations: (Station & { figure: HTMLElement })[] = [];
    #taken: readonly Box[] = [];
    #seats: Hold[] = [];
    #sky: Sky = { width: 0, y: 0, metre: 0 };
    // The picture is there, and how many visitors are online, once that is known.
    #isThere = false;
    #online = 0;
    // Set from the moment nobody knows any more.
    #forget: (() => void) | undefined;
    #quiet: readonly number[] = [];
    #least = 0;
    #jolts: Jolt[] = [];
    // What puts out each figure that shows.
    readonly #hides = new Map<HTMLElement, () => void>();

    constructor(options: LineOptions) {
        const { scene, line, random, environment } = options;
        this.#options = options;
        const inkOf = (name: string): string =>
            scene.colors[name]?.light ?? WHITE;
        this.#inks = { glow: inkOf(line.glow), core: inkOf(line.core) };
        this.#plumage = {
            body: inkOf(line.birds.body),
            back: inkOf(line.birds.back),
            throat: inkOf(line.birds.throat),
        };
        this.#birds = new Birds({
            seats: line.seats,
            clock: this.#clock,
            random,
            isFeared: (perch): boolean => this.#isFeared(perch),
        });
        this.#flock = new Flock(this.#clock, random);
        this.#frame = new Frame({
            clock: this.#clock,
            environment,
            onFrame: (): void => {
                this.#draw();
            },
            idle: (): boolean =>
                this.#jolts.length === 0 &&
                !this.#flock.isMoving &&
                !this.#birds.isMoving,
        });
        this.#course = this.#place();
    }

    // The page has moved it.
    place(): void {
        this.#course = this.#place();
        this.#draw();
    }

    // The picture is whole: every figure shows, and the birds come. The figures outlast what the monkey says
    // then: his bubble covers a part of them on a short page.
    arrive(): void {
        this.#isThere = true;
        this.#show('box', undefined, data.figure.first);
        this.#settle();
    }

    // That many visitors are online, or nobody knows any more: the birds then stay a while, as a stream that
    // is lost often comes back at once. One that stays lost says so again and again.
    gather(online: number | null): void {
        if (online !== null) {
            this.#forget?.();
            this.#forget = undefined;
            this.#count(online);
        } else if (!this.#forget) {
            this.#forget = this.#clock.after(data.bird.grace, () => {
                this.#count(0);
            });
            this.#frame.wake();
        }
    }

    // Current runs along the wire, and each of these figures shows as it passes: all of them unless it is
    // told which. Under reduced motion they only show.
    jolt(from: Origin, names?: readonly string[]): void {
        if (this.#isThere) {
            this.#show(from, names, data.figure.stays);
        }
    }

    // The picture shakes.
    scare(): void {
        this.#birds.scare();
        this.#frame.wake();
    }

    #isFeared({ x, y, metre }: Seat): boolean {
        const visitor = this.#options.visitor();
        return (
            visitor !== undefined &&
            Math.hypot(visitor.x - x, visitor.y - y) < data.away.fear * metre
        );
    }

    #show(
        from: Origin,
        names: readonly string[] | undefined,
        stays: number,
    ): void {
        const { reducedMotion } = this.#options;
        const since = reducedMotion ? 0 : this.#run(from);
        for (const { figure, far } of this.#stations) {
            if (names?.includes(String(figure.dataset.figure)) ?? true) {
                const passes = reducedMotion
                    ? 0
                    : passesAt(this.#course, from, far);
                this.#clock.after(Math.max(0, passes - since), () => {
                    this.#light(figure, stays);
                });
            }
        }
        this.#frame.wake();
    }

    // The picture is gone: nothing runs on it any more.
    vanish(): void {
        this.#isThere = false;
        this.#jolts = [];
        this.#birds.clear();
        this.#flock.clear();
        this.#placeWords();
        this.#layer.hide();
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
        this.#birds.jolt((seat) =>
            passesAt(this.#course, from, this.#seats[seat]?.far ?? 0),
        );
        return 0;
    }

    // Nothing shows once the picture is gone.
    #light(figure: HTMLElement, stays: number): void {
        if (!this.#isThere) {
            return;
        }
        this.#hides.get(figure)?.();
        figure.dataset.shown = 'true';
        this.#hides.set(
            figure,
            this.#clock.after(stays, () => {
                delete figure.dataset.shown;
            }),
        );
    }

    #count(online: number): void {
        if (online !== this.#online) {
            this.#online = online;
            this.#settle();
        }
    }

    // As many birds as there are visitors, and what says so over them.
    #settle(): void {
        if (!this.#isThere) {
            return;
        }
        const { reducedMotion } = this.#options;
        this.#birds.gather(this.#online, reducedMotion);
        if (!reducedMotion) {
            this.#flock.gather(this.#online);
        }
        this.#placeWords();
        this.#frame.wake();
    }

    #place(): Course {
        const { scene, line, figures, quiet } = this.#options;
        const meters = this.#options.meters();
        const view = this.#options.view();
        const page = this.#options.page();
        const course = courseOf(
            scene,
            line,
            view,
            Math.min(Infinity, ...meters.map(({ top }) => top)),
        );
        const seats = clearSeats(scene, line, view, page);
        this.#taken = page.map(widened);
        const count = figures.length;
        const high = Math.max(0, ...figures.map((each) => each.offsetHeight));
        const birds = aroundBirds(seats);
        this.#stations = stationsOf(
            course,
            birds,
            { count, high },
            this.#taken,
            view,
        ).flatMap((station, i) => {
            const figure = figures[i];
            return figure ? [{ ...station, figure }] : [];
        });
        for (const { figure, x, isUnder, box } of this.#stations) {
            figure.toggleAttribute('data-under', isUnder);
            figure.style.transform = `translate(${String(x)}px, ${String(box.top)}px) translate(-50%)`;
        }
        this.#seats = seats.map((seat) => ({
            ...seat,
            far: farAt(course, seat.x),
        }));
        const { width } = view;
        const { y = 0, metre = 0 } = seats[0] ?? {};
        const perches = perchesOf(scene, line, view, {
            taken: [
                ...page,
                ...meters,
                ...this.#stations.map(({ box }) => box),
            ],
            most: metre,
        });
        const beyond = beyondOf(scene, line, view);
        this.#birds.place({ width, seats, perches, beyond });
        this.#sky = { width, y: y - data.flock.over, metre };
        this.#quiet = quiet();
        this.#least = view.quiet;
        // From the sky over the wire down to the foot of the pole.
        const ys = course.points.map((point) => point.y);
        const top = Math.floor(Math.min(...ys) - data.flock.sky);
        this.#layer.fit(top, Math.ceil(Math.max(...ys) + ROOM), width);
        this.#placeWords();
        return course;
    }

    // Around the birds that are here to stay, with what they say where there is room.
    #placeWords(): void {
        const { words } = this.#options;
        if (!words) {
            return;
        }
        const seats = this.#birds.here.flatMap(
            ({ seat }) => this.#seats[seat] ?? [],
        );
        words.hidden = seats.length === 0;
        if (words.hidden) {
            return;
        }
        const birds = aroundBirds(seats);
        const { style } = words;
        style.transform = `translate(${String(birds.left)}px, ${String(birds.top)}px)`;
        const wide = `${String(birds.right - birds.left)}px`;
        style.width = wide;
        style.height = `${String(birds.bottom - birds.top)}px`;
        style.setProperty('--wide', wide);
        style.setProperty('--from', `${String(birds.left)}px`);
        // The stylesheet keeps them inside the page, however long they are.
        const said = words.firstElementChild?.getBoundingClientRect();
        if (said) {
            const left =
                birds.left + said.left - words.getBoundingClientRect().left;
            const top = topOfWords(
                { left, right: left + said.width, high: said.height },
                birds,
                this.#stations.map(({ box }) => box),
                this.#taken,
            );
            style.setProperty('--at', `${String(top - birds.top)}px`);
        }
    }

    #draw(): void {
        const now = this.#clock.now();
        const lit = this.#jolts.map(({ from, since }) =>
            litAt(this.#course, from, now - since),
        );
        const jolts = this.#jolts.filter((_, i) => lit[i]);
        const swallows = [
            ...this.#flock.at(now, this.#sky),
            ...this.#birds.at(),
        ];
        this.#jolts = jolts;
        if (jolts.length + swallows.length === 0) {
            this.#layer.hide();
            return;
        }
        const pen = this.#layer.show(this.#options.canvas);
        if (pen) {
            for (const way of lit) {
                this.#spark(pen, way);
            }
            for (const swallow of swallows) {
                this.#swallow(pen, swallow);
            }
        }
    }

    #swallow(pen: CanvasRenderingContext2D, bird: Swallow): void {
        const layer = this.#layer;
        drawSwallow(
            pen,
            {
                ...bird,
                ...layer.at(bird),
                metre: bird.metre * layer.pixels,
            },
            this.#plumage,
            quietAt(this.#quiet, this.#least, bird),
        );
    }

    #spark(
        pen: CanvasRenderingContext2D,
        lit: readonly [tail: number, head: number] | undefined,
    ): void {
        if (!lit) {
            return;
        }
        const [tail, head] = lit;
        const way = Math.sign(head - tail);
        const parts = [...steps(0, Math.abs(head - tail), data.jolt.every)];
        const points = parts.map((far): Lit => {
            const at = placeOn(this.#course, tail + way * far);
            return {
                ...this.#layer.at(at),
                light: quietAt(this.#quiet, this.#least, at),
            };
        });
        drawSpark(pen, points, this.#inks, {
            pixels: this.#layer.pixels,
            random: this.#options.random,
        });
    }
}
