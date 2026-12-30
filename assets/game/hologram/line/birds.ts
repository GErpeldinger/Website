import type { ClockView } from '../../clock/clock';
import { chance, within } from '../../projection/dice';
import { clamp, lerp } from '../../projection/vector';
import data from './line.json';
import { lookAmong } from './looks';
import { AT_EASE } from './pose';
import type { Swallow } from './swallow';
import { Temper } from './temper';

export type Seat = Readonly<{ x: number; y: number; metre: number }>;

interface Bird {
    seat: number;
    temper: Temper;
    // The side of the page it comes from and leaves by, and how far over its seat.
    fromLeft: boolean;
    high: number;
    since: number;
    leaving: boolean;
}

const { lasts, apart, out, high, bounce, ground } = data.flight;

// Its wings at that moment: quick beats, and a glide now and then.
export const wingsAt = (time: number, seat: number): number =>
    Math.round(Math.sin(time / 340 + seat)) === 1
        ? 0.25
        : Math.sin(time / 38 + seat);

const wayOf = ({ since, leaving }: Bird, now: number): number => {
    const gone = clamp((now - since) / lasts, 0, 1);
    return leaving ? 1 - gone : gone;
};

// The birds of the wire, one for each visitor online as long as there are seats. Each comes flying from a
// side of the page and sits; the last that came is the first to leave. Now and then, one of them moves a
// little; as a jolt passes, each has its own way to feel it.
export class Birds {
    // Where each seat is from left to right, whatever the unit.
    readonly #seats: readonly number[];
    readonly #clock: ClockView;
    readonly #random: () => number;
    // In the order they came.
    #birds: Bird[] = [];
    #endWait: (() => void) | undefined;

    constructor(
        seats: readonly number[],
        clock: ClockView,
        random: () => number,
    ) {
        this.#seats = seats;
        this.#clock = clock;
        this.#random = random;
    }

    // As many as that from now on. Under reduced motion they are there, or gone, at once, and hold still.
    gather(count: number, reducedMotion: boolean): void {
        const now = this.#clock.now();
        const { here } = this;
        const wanted = Math.min(count, this.#seats.length);
        const start = (i: number): number =>
            reducedMotion ? now - lasts : now + i * apart;
        for (const [i, bird] of here.slice(wanted).toReversed().entries()) {
            const left = 1 - wayOf(bird, now);
            bird.leaving = true;
            // One still on its way turns back from where it is.
            bird.since = left > 0 ? now - left * lasts : start(i);
        }
        // The seats go in order, so those who stay have the first ones.
        for (let seat = here.length; seat < wanted; seat += 1) {
            this.#birds.push(this.#hatch(seat, start(seat - here.length)));
        }
        if (wanted > 0 && !reducedMotion && !this.#endWait) {
            this.#wait();
        }
    }

    clear(): void {
        this.#endWait?.();
        this.#endWait = undefined;
        this.#birds = [];
    }

    // Those who are here to stay, on their seats or on their way to them.
    get here(): Bird[] {
        return this.#birds.filter(({ leaving }) => !leaving);
    }

    get isMoving(): boolean {
        const now = this.#clock.now();
        return this.#birds.some(
            ({ since, temper }) => now - since < lasts || temper.isBusy(now),
        );
    }

    // A jolt runs along the wire, and passes under each seat in that many ms.
    jolt(passesIn: (seat: number) => number): void {
        const now = this.#clock.now();
        const row = this.here.toSorted(
            (a, b) => this.#seatAt(a.seat) - this.#seatAt(b.seat),
        );
        for (const [i, bird] of row.entries()) {
            const at = now + passesIn(bird.seat);
            if (this.#sits(bird, at)) {
                bird.temper.feel(at, [row[i - 1]?.temper, row[i + 1]?.temper]);
            }
        }
    }

    // Where they are, on a page that wide. One that has not left its side yet is out of
    // it, and one that has reached it is forgotten.
    at(seats: readonly Seat[], width: number): Swallow[] {
        const now = this.#clock.now();
        this.#birds = this.#birds.filter(
            ({ leaving, since }) => !leaving || now - since < lasts,
        );
        return this.#birds.flatMap((bird) => {
            const seat = seats[bird.seat];
            return seat ? [this.#place(bird, seat, width)] : [];
        });
    }

    #place(bird: Bird, seat: Seat, width: number): Swallow {
        const now = this.#clock.now();
        const { temper, fromLeft, leaving } = bird;
        const way = wayOf(bird, now);
        if (way === 1) {
            return {
                ...seat,
                facing: temper.look.facing,
                flies: false,
                look: temper.look,
                pose: temper.pose(now),
            };
        }
        // It slows as it comes near, and bounds as swallows do.
        const far = (1 - way) ** 2;
        const side = fromLeft ? -out : width + out;
        const bound = Math.sin(way * Math.PI * 3) * bounce * far;
        return {
            x: lerp(seat.x, side, far),
            y: seat.y - bird.high * far - bound,
            metre: seat.metre,
            facing: leaving === fromLeft ? -1 : 1,
            // Upright as it takes off and as it lands.
            flies: 1 - way > ground,
            look: temper.look,
            pose: { ...AT_EASE, wings: wingsAt(now, bird.seat) },
        };
    }

    #seatAt(seat: number): number {
        return this.#seats[seat] ?? 0;
    }

    #sits({ since, leaving }: Bird, at: number): boolean {
        return !leaving && at - since >= lasts;
    }

    #hatch(seat: number, since: number): Bird {
        const random = this.#random;
        return {
            seat,
            temper: new Temper(
                lookAmong(
                    this.here.map(({ temper }) => temper.look),
                    random,
                ),
                random,
            ),
            fromLeft: chance(random, 0.5),
            high: within(high, random),
            since,
            leaving: false,
        };
    }

    // One of those who sit still moves a little, then another, later.
    #wait(): void {
        this.#endWait = this.#clock.after(
            within(data.pastimes, this.#random),
            () => {
                this.#endWait = undefined;
                const now = this.#clock.now();
                const still = this.here.filter(
                    (bird) => this.#sits(bird, now) && !bird.temper.isBusy(now),
                );
                still[Math.floor(this.#random() * still.length)]?.temper.pass(
                    now,
                );
                if (this.#birds.length > 0) {
                    this.#wait();
                }
            },
        );
    }
}
