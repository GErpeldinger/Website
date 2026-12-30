import type { ClockView } from '../../clock/clock';
import { lerp } from '../../projection/vector';
import { wingsAt } from './birds';
import data from './line.json';
import { PLAIN } from './looks';
import { AT_EASE } from './pose';
import type { Swallow } from './swallow';

// Where a bird of the flock is in it: how late it follows, and how far aside.
interface Place {
    late: number;
    x: number;
    y: number;
}

// The sky it turns in: the width of the page, the height of its middle and the size of a metre there.
export interface Sky {
    width: number;
    y: number;
    metre: number;
}

const { steps, lasts, rest, late, spread, small } = data.flock;

// How many birds it has for that many visitors: it grows by steps, and no further than the last.
const sizeFor = (online: number): number =>
    steps.findLast(({ from }) => online >= from)?.birds ?? 0;

// The middle of the flock at a part of its way across the page, turning back on itself twice.
const middleAt = (
    part: number,
    { width, y }: Sky,
): { x: number; y: number } => ({
    x:
        lerp(-spread * 2, width + spread * 2, part) +
        Math.sin(part * Math.PI * 4) * width * 0.14,
    y: y - Math.cos(part * Math.PI * 3) * spread,
});

// The visitors that the wire has no seat for: a flock that crosses the sky as it comes or grows, then now
// and then. Nothing moves in between, and one on its way keeps the birds it left with.
export class Flock {
    readonly #clock: ClockView;
    readonly #random: () => number;
    #size = 0;
    #birds: Place[] = [];
    #since = 0;
    #cancel: (() => void) | undefined;

    constructor(clock: ClockView, random: () => number) {
        this.#clock = clock;
        this.#random = random;
    }

    gather(online: number): void {
        const size = sizeFor(online);
        const grown = size > this.#size;
        this.#size = size;
        if (grown && !this.isMoving) {
            this.#fly();
        }
    }

    get isMoving(): boolean {
        return this.#birds.length > 0;
    }

    // Where its birds are, behind each other. None between two flights.
    at(now: number, sky: Sky): Swallow[] {
        const part = (now - this.#since) / lasts;
        return this.#birds.map(({ late, x, y }, i) => {
            const own = middleAt(part - late, sky);
            const behind = middleAt(part - late - 0.01, sky);
            return {
                x: own.x + x * spread,
                y: own.y + y * spread,
                metre: sky.metre * small,
                facing: Math.sign(own.x - behind.x) as Swallow['facing'],
                flies: true,
                look: PLAIN,
                pose: { ...AT_EASE, wings: wingsAt(now, i) },
            };
        });
    }

    clear(): void {
        this.#cancel?.();
        this.#size = 0;
        this.#birds = [];
    }

    #fly(): void {
        this.#cancel?.();
        if (this.#size === 0) {
            return;
        }
        const place = (): number => this.#random() * 2 - 1;
        this.#since = this.#clock.now();
        this.#birds = Array.from({ length: this.#size }, () => ({
            late: this.#random() * late,
            x: place(),
            y: place(),
        }));
        this.#cancel = this.#clock.after(lasts * (1 + late), () => {
            this.#birds = [];
            this.#cancel = this.#clock.after(
                lerp(rest.least, rest.most, this.#random()),
                () => {
                    this.#fly();
                },
            );
        });
    }
}
