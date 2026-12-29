import type {
    Box as PageBox,
    Point as PagePoint,
} from '../../events/game_events';
import { Clock } from '../../clock/clock';
import { recur } from '../../clock/recur';
import { within } from '../../projection/dice';
import { Frame, type FrameEnvironment } from '../../frame/frame';
import { land } from '../../projection/land';
import type { Box, Habitat, Scene } from '../../projection/scene';
import type { Point } from '../../projection/vector';
import type { View } from '../../projection/view';
import { quietAt } from '../page_text';
import { sketch, type Inks } from './pencil';
import { Sheet } from './sheet';
import data from './squirrel.json';
import { bolt, momentAt, outing, type Moment, type Outing } from './steps';

export interface SquirrelOptions {
    scene: Scene;
    habitat: Habitat;
    // It is drawn right over the picture.
    canvas: HTMLCanvasElement;
    // Where the scene is on the page, and where the text is that the picture dims behind.
    view: () => View;
    quiet: () => readonly number[];
    // How torn the picture is, from 0 to 1.
    tear: () => number;
    // Someone is in the scene, whatever he does there.
    occupied: () => boolean;
    random: () => number;
    environment: FrameEnvironment | undefined;
    // It stops in sight, at that point of the page.
    onSeen: (at: PagePoint) => void;
}

// How much it fades where the picture is wholly torn.
const FADE = 0.6;
const WHITE = '#ffffff';

interface Out {
    outing: Outing;
    since: number;
    view: View;
    quiet: readonly number[];
    bolting: boolean;
    seen: boolean;
}

// The rectangle of the page that a box of the scene takes.
const around = (
    [x0, y0, z0, x1, y1, z1]: Box,
    aside: number,
    on: (point: Point) => PagePoint,
): PageBox => {
    const corners = [x0, x1].flatMap((x) =>
        [y0, y1].flatMap((y) => [z0, z1].map((z) => on([x + aside, y, z]))),
    );
    const [left, right] = [Math.min, Math.max].map((most) =>
        most(...corners.map(({ x }) => x)),
    ) as [number, number];
    const [top, bottom] = [Math.min, Math.max].map((most) =>
        most(...corners.map(({ y }) => y)),
    ) as [number, number];
    return { x: left, y: top, width: right - left, height: bottom - top };
};

// A squirrel that lives in the picture: a small canvas of its own over it, there only while it is out,
// so the picture is never drawn again for it. Between two outings, and while it holds still, its loop
// sleeps.
export class Squirrel {
    readonly #options: SquirrelOptions;
    readonly #clock = new Clock();
    readonly #frame: Frame;
    readonly #sheet = new Sheet();
    readonly #inks: Inks;
    #out: Out | undefined;
    #drawn = 0;
    // It holds still since it was last drawn: ends the wait for its next move.
    #endStill: (() => void) | undefined;
    // Night has come, or someone is in the garden.
    #asleep = false;
    #shy = false;

    constructor(options: SquirrelOptions) {
        this.#options = options;
        const { scene, habitat } = options;
        this.#inks = {
            coat: scene.colors[habitat.coat]?.light ?? WHITE,
            belly: scene.colors[habitat.belly]?.light ?? WHITE,
        };
        this.#frame = new Frame({
            clock: this.#clock,
            environment: options.environment,
            onFrame: (): void => {
                this.#step();
            },
            idle: (): boolean => !this.#out || this.#endStill !== undefined,
        });
        const { random } = options;
        recur(
            this.#clock,
            {
                first: () => within(data.first, random),
                every: () => within(data.every, random),
            },
            () => {
                this.come();
            },
        );
        this.#frame.wake();
    }

    // By day and at dusk only. One that is out goes home at its own pace.
    set asleep(asleep: boolean) {
        this.#asleep = asleep;
    }

    // Someone comes into the garden: it leaves, and doesn't come back before he has gone.
    set shy(shy: boolean) {
        this.#shy = shy;
        if (shy) {
            this.scare();
        }
    }

    // It comes now, if it may: on the run of that name, or on any.
    come(name?: string): void {
        const { habitat, random, view, quiet, canvas, occupied } =
            this.#options;
        // No canvas on the page: no picture to live in.
        if (
            this.#out ||
            this.#asleep ||
            this.#shy ||
            occupied() ||
            !canvas.parentElement
        ) {
            return;
        }
        const { runs } = habitat;
        const run =
            runs.find((each) => each.name === name) ??
            runs[Math.floor(random() * runs.length)] ??
            runs[0];
        const seen = view();
        this.#out = {
            outing: outing(run, seen.narrow, random),
            since: this.#clock.now(),
            view: seen,
            quiet: quiet(),
            bolting: false,
            seen: false,
        };
        this.#drawn = -Infinity;
        canvas.after(this.#sheet.element);
        this.#frame.wake();
    }

    // Something shook the air: it bolts for the nearest end of its way.
    scare(): void {
        const out = this.#out;
        if (!out || out.bolting) {
            return;
        }
        const now = this.#clock.now();
        const time = now - out.since;
        // In the leaves already, it is as good as gone.
        if (momentAt(out.outing, time)?.shown !== 1) {
            return;
        }
        out.outing = bolt(out.outing, time);
        out.since = now;
        out.bolting = true;
        this.#moves();
        this.#frame.wake();
    }

    // The picture is gone, or was drawn anew for another page: it is no longer there.
    vanish(): void {
        this.#out = undefined;
        this.#sheet.element.remove();
    }

    stop(): void {
        this.vanish();
        this.#frame.stop();
    }

    #moves(): void {
        this.#endStill?.();
        this.#endStill = undefined;
    }

    #step(): void {
        const out = this.#out;
        if (!out) {
            return;
        }
        const now = this.#clock.now();
        const moment = momentAt(out.outing, now - out.since);
        if (!moment) {
            this.vanish();
        } else if (now - this.#drawn >= data.picture) {
            this.#drawn = now;
            this.#draw(out, moment);
            this.#rest(out, moment, now - out.since);
        }
    }

    #draw({ view, quiet }: Out, { at, pose, turn, leg, shown }: Moment): void {
        const { scene, habitat, tear } = this.#options;
        const on = (point: Point): ReturnType<typeof land> =>
            land(point, scene.camera, view);
        const { x, y, depth } = on(at);
        const [from, to] = leg;
        const sheet = this.#sheet;
        sheet.element.style.opacity = String(
            shown * quietAt(quiet, view.quiet, { x, y }) * (1 - FADE * tear()),
        );
        const paper = sheet.place({
            x,
            y,
            unit: Math.max(data.least, (habitat.tall * view.focal) / depth),
        });
        if (!paper) {
            return;
        }
        sketch(
            paper,
            { pose, turn, flipped: on(to).x < on(from).x },
            this.#inks,
        );
        for (const { box, narrow = 0 } of habitat.covers) {
            if (at[2] > box[5]) {
                sheet.hide(around(box, view.narrow ? narrow : 0, on));
            }
        }
    }

    // Drawn, it may hold still: nothing to do until it moves again. Someone may see it there.
    #rest(out: Out, { at, still, until }: Moment, time: number): void {
        const { scene, onSeen } = this.#options;
        this.#moves();
        if (still) {
            this.#endStill = this.#clock.after(until - time, () => {
                this.#endStill = undefined;
            });
        }
        const { seen } = out.outing;
        if (!out.seen && seen !== undefined && time >= seen) {
            out.seen = true;
            const { x, y } = land(at, scene.camera, out.view);
            onSeen({ x, y });
        }
    }
}
