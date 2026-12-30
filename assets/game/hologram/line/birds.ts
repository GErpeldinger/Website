import { clamp, lerp } from '../../projection/vector';
import data from './line.json';

// A swallow as it is drawn: where it is on the page, how long a metre is there, which way it looks, and
// how high its wings are when it flies, from -1 to 1.
export interface Swallow {
    x: number;
    y: number;
    metre: number;
    facing: 1 | -1;
    wings?: number;
}

export type Seat = Readonly<{ x: number; y: number; metre: number }>;

interface Bird {
    seat: number;
    // The side of the page it comes from and leaves by, and how far over its seat.
    fromLeft: boolean;
    high: number;
    since: number;
    leaving: boolean;
}

const { lasts, apart, out, high, bounce } = data.flight;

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
// side of the page and sits; the last that came is the first to leave.
export class Birds {
    readonly #seats: number;
    readonly #random: () => number;
    // In the order they came.
    #birds: Bird[] = [];

    constructor(seats: number, random: () => number) {
        this.#seats = seats;
        this.#random = random;
    }

    // As many as that from now on. Under reduced motion they are there, or gone, at once.
    gather(count: number, now: number, reducedMotion: boolean): void {
        const here = this.here;
        const wanted = Math.min(count, this.#seats);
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
            this.#birds.push({
                seat,
                fromLeft: this.#random() < 0.5,
                high: lerp(high.least, high.most, this.#random()),
                since: start(seat - here.length),
                leaving: false,
            });
        }
    }

    clear(): void {
        this.#birds = [];
    }

    // Those who are here to stay, on their seats or on their way to them.
    get here(): Bird[] {
        return this.#birds.filter(({ leaving }) => !leaving);
    }

    isMoving(now: number): boolean {
        return this.#birds.some(({ since }) => now - since < lasts);
    }

    // Where they are, on a page that wide. One that has not left its side yet is out of
    // it, and one that has reached it is forgotten.
    at(now: number, seats: readonly Seat[], width: number): Swallow[] {
        this.#birds = this.#birds.filter(
            ({ leaving, since }) => !leaving || now - since < lasts,
        );
        return this.#birds.flatMap((bird) => {
            const seat = seats[bird.seat];
            const way = wayOf(bird, now);
            if (!seat) {
                return [];
            }
            if (way === 1) {
                return [{ ...seat, facing: bird.seat % 3 === 0 ? -1 : 1 }];
            }
            // It slows as it comes near, and bounds as swallows do.
            const far = (1 - way) ** 2;
            const side = bird.fromLeft ? -out : width + out;
            const bound = Math.sin(way * Math.PI * 3) * bounce * far;
            return [
                {
                    x: lerp(seat.x, side, far),
                    y: seat.y - bird.high * far - bound,
                    metre: seat.metre,
                    facing: bird.leaving === bird.fromLeft ? -1 : 1,
                    wings: wingsAt(now, bird.seat),
                },
            ];
        });
    }
}
