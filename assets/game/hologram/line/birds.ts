import type { ClockView } from '../../clock/clock';
import { chance, within, type Dice } from '../../projection/dice';
import data from './line.json';
import { lookAmong } from './looks';
import { AT_EASE } from './pose';
import { Storm } from './storm';
import type { Swallow } from './swallow';
import { Temper } from './temper';
import {
    flown,
    isOver,
    placeOf,
    sitsAt,
    type Places,
    type Seat,
    type Stop,
    type Trip,
} from './trips';

interface Bird {
    seat: number;
    temper: Temper;
    // The side of the page it comes from and leaves by.
    side: Stop;
    // The last one it left for, which it may not have started or may have ended.
    trip: Trip;
}

export interface BirdsOptions {
    // Where each seat is from left to right, whatever the unit.
    seats: readonly number[];
    clock: ClockView;
    random: Dice;
    // Something there keeps them away from that perch.
    isFeared: (perch: Seat) => boolean;
}

const { lasts, apart, high } = data.flight;
const { away } = data;
const WIRE: Stop = { at: 'wire' };

// Its wings at that moment: quick beats, and a glide now and then.
export const wingsAt = (time: number, seat: number): number =>
    Math.round(Math.sin(time / 340 + seat)) === 1
        ? 0.25
        : Math.sin(time / 38 + seat);

const shuffled = <T>(all: readonly T[], random: Dice): T[] =>
    all
        .map((each) => ({ each, rank: random() }))
        .toSorted((a, b) => a.rank - b.rank)
        .map(({ each }) => each);

// The birds of the wire, one for each visitor online as long as there are seats. Each comes flying from a
// side of the page and sits; the last that came is the first to leave. Now and then, one of them moves a
// little; as a jolt passes, each has its own way to feel it. Too many jolts send them elsewhere until it is over.
export class Birds {
    readonly #options: BirdsOptions;
    readonly #storm: Storm;
    #places: Places = { width: 0, seats: [], perches: [], beyond: [] };
    // In the order they came.
    #birds: Bird[] = [];
    // What the last jolt takes to get under each seat.
    #passesIn: (seat: number) => number = () => 0;
    #endWait: (() => void) | undefined;
    #endWatch: (() => void) | undefined;

    constructor(options: BirdsOptions) {
        this.#options = options;
        this.#storm = new Storm({
            clock: options.clock,
            onTooMuch: (): void => {
                this.#scatter();
            },
            onQuiet: (): number => this.#sendScout(),
            onOver: (): void => {
                this.#comeBack();
            },
        });
    }

    // The page has these places now. One whose perch is gone is lost to sight.
    place(places: Places): void {
        this.#places = places;
        for (const bird of this.#birds) {
            const { to } = bird.trip;
            if (to.at === 'perch' && !places.perches[to.perch]) {
                bird.trip = this.#there(this.#beyond());
            }
        }
    }

    // As many as that from now on. Under reduced motion they are there, or gone, at once, and hold still.
    gather(count: number, reducedMotion: boolean): void {
        const { here } = this;
        const wanted = Math.min(count, this.#options.seats.length);
        for (const [i, bird] of here.slice(wanted).toReversed().entries()) {
            this.#leave(bird, reducedMotion ? undefined : i * apart);
        }
        // The seats go in order, so those who stay have the first ones.
        for (let seat = here.length; seat < wanted; seat += 1) {
            const bird = this.#hatch(seat);
            this.#birds.push(bird);
            if (reducedMotion) {
                bird.trip = this.#there(WIRE);
            } else {
                this.#welcome(bird, (seat - here.length) * apart);
            }
        }
        if (wanted > 0 && !reducedMotion && !this.#endWait) {
            this.#wait();
        }
    }

    clear(): void {
        this.#endWait?.();
        this.#endWait = undefined;
        this.#endWatch?.();
        this.#endWatch = undefined;
        this.#storm.clear();
        this.#birds = [];
    }

    // Those who are here to stay, wherever they are for now.
    get here(): Bird[] {
        return this.#birds.filter(({ trip }) => trip.to.at !== 'side');
    }

    get isMoving(): boolean {
        const now = this.#now;
        return this.#birds.some(
            ({ trip, temper }) => !isOver(trip, now) || temper.isBusy(now),
        );
    }

    // A jolt runs along the wire, and passes under each seat in that many ms.
    jolt(passesIn: (seat: number) => number): void {
        this.#passesIn = passesIn;
        this.#storm.jolt();
        const { seats } = this.#options;
        const row = this.here.toSorted(
            (a, b) => (seats[a.seat] ?? 0) - (seats[b.seat] ?? 0),
        );
        for (const [i, { seat, trip, temper }] of row.entries()) {
            const at = this.#now + passesIn(seat);
            if (trip.to.at === 'wire' && isOver(trip, at)) {
                temper.feel(at, [row[i - 1]?.temper, row[i + 1]?.temper]);
            }
        }
    }

    // The picture shakes: those on a perch fly off, far away, or to the wire when it is quiet again.
    scare(): void {
        const { random } = this.#options;
        for (const bird of this.#perched) {
            this.#send(bird, this.#beyond(), random() * apart);
        }
        for (const bird of this.#recalled) {
            const left = bird.trip.since - this.#now;
            this.#send(bird, WIRE, Math.min(left, random() * apart));
        }
    }

    // Where they are on the page. One that is out of it is forgotten, one over the forest is not seen.
    at(): Swallow[] {
        const now = this.#now;
        this.#birds = this.#birds.filter(
            ({ trip }) => trip.to.at !== 'side' || !isOver(trip, now),
        );
        return this.#birds.flatMap((bird) => this.#draw(bird, now) ?? []);
    }

    get #now(): number {
        return this.#options.clock.now();
    }

    get #perched(): Bird[] {
        return this.#birds.filter(({ trip }) => trip.to.at === 'perch');
    }

    // Those who wait on their perch for their turn to go back to the wire.
    get #recalled(): Bird[] {
        return this.#birds.filter(
            ({ trip: { from, to, since } }) =>
                from.at === 'perch' && to.at === 'wire' && since > this.#now,
        );
    }

    #draw({ seat, temper, trip }: Bird, now: number): Swallow | undefined {
        const { look } = temper;
        const stop = this.#stopOf(trip, now);
        if (stop) {
            const place = placeOf(stop, seat, this.#places);
            return sitsAt(stop)
                ? place && {
                      ...place,
                      facing: look.facing,
                      flies: false,
                      look,
                      pose: temper.pose(now),
                  }
                : undefined;
        }
        const at = this.#flown(seat, trip, now);
        return (
            at && {
                ...at,
                look,
                pose: { ...AT_EASE, wings: wingsAt(now, seat) },
            }
        );
    }

    // Where it is when it is not in the air.
    #stopOf(trip: Trip, now: number): Stop | undefined {
        if (isOver(trip, now)) {
            return trip.to;
        }
        return now < trip.since ? trip.from : undefined;
    }

    #flown(
        seat: number,
        trip: Trip,
        now: number,
    ): ReturnType<typeof flown> | undefined {
        const [from, to] = [trip.from, trip.to].map((stop) =>
            placeOf(stop, seat, this.#places),
        );
        return from && to && flown(trip, [from, to], now);
    }

    #hatch(seat: number): Bird {
        const { random } = this.#options;
        const looks = this.here.map(({ temper }) => temper.look);
        const temper = new Temper(lookAmong(looks, random), random);
        const side: Stop = {
            at: 'side',
            isLeft: chance(random, 0.5),
            high: within(high, random),
        };
        return { seat, temper, side, trip: this.#there(side) };
    }

    // A trip that is over.
    #there(to: Stop): Trip {
        return { from: to, to, since: this.#now, lasts: 0 };
    }

    // It leaves for there in that many ms, from where it is.
    #send(bird: Bird, to: Stop, late: number): void {
        const { trip, seat } = bird;
        const now = this.#now;
        const place = this.#flown(seat, trip, now);
        const from =
            this.#stopOf(trip, now) ?? (place ? { at: 'air', place } : trip.to);
        // In the air, it doesn't wait.
        const since = from.at === 'air' ? now : now + late;
        bird.trip = { from, to, since, lasts: this.#timeOf(from, to) };
        bird.temper.leave(since);
        this.#watch();
    }

    #timeOf(from: Stop, to: Stop): number {
        const { random } = this.#options;
        if ([from.at, to.at].includes('beyond')) {
            return within(away.far, random);
        }
        return sitsAt(from) && sitsAt(to) ? within(away.near, random) : lasts;
    }

    // It goes for good, at once under reduced motion.
    #leave(bird: Bird, late: number | undefined): void {
        const isSeen = this.#stopOf(bird.trip, this.#now)?.at !== 'beyond';
        if (late !== undefined && isSeen) {
            this.#send(bird, bird.side, late);
        } else {
            bird.trip = this.#there(bird.side);
        }
    }

    // A new one comes to the wire, or beside those who left it.
    #welcome(bird: Bird, late: number): void {
        const to = this.#storm.isOn
            ? this.#refuge(bird, this.#freeFor(bird))
            : WIRE;
        if (to.at === 'beyond') {
            bird.trip = this.#there(to);
        } else {
            this.#send(bird, to, late);
        }
    }

    // They leave the wire as the jolt passes, each in its time, for the perches or for the forest.
    #scatter(): void {
        const { random } = this.#options;
        const free = this.#freeFor();
        const leaving = this.here.filter(({ trip }) => trip.to.at === 'wire');
        for (const bird of shuffled(leaving, random)) {
            const to = this.#refuge(bird, free);
            const late = this.#passesIn(bird.seat) + random() * away.late;
            this.#send(bird, to, late);
        }
    }

    // The nearest of these perches, which is then taken, or over the forest once there is none.
    #refuge({ seat }: Bird, free: number[]): Stop {
        const { seats, perches } = this.#places;
        const own = seats[seat];
        const farOf = (perch: number): number => {
            const at = perches[perch];
            return own && at ? Math.hypot(at.x - own.x, at.y - own.y) : 0;
        };
        const [nearest] = free.toSorted((a, b) => farOf(a) - farOf(b));
        if (nearest === undefined) {
            return this.#beyond();
        }
        free.splice(free.indexOf(nearest), 1);
        return { at: 'perch', perch: nearest };
    }

    // Some of the perches that nobody else has, by the dice: as many as may still be taken.
    #freeFor(mover?: Bird): number[] {
        const taken = this.#perched.flatMap((bird) => {
            const { to } = bird.trip;
            return to.at === 'perch' && bird !== mover ? [to.perch] : [];
        });
        const free = this.#places.perches.flatMap((perch, i) =>
            perch && !taken.includes(i) && !this.#options.isFeared(perch)
                ? [i]
                : [],
        );
        return shuffled(free, this.#options.random).slice(
            0,
            Math.max(0, away.most - taken.length),
        );
    }

    #beyond(): Stop {
        const { beyond } = this.#places;
        const way = Math.floor(this.#options.random() * beyond.length);
        return { at: 'beyond', way };
    }

    get #away(): Bird[] {
        return shuffled(
            this.here.filter(({ trip }) => trip.to.at !== 'wire'),
            this.#options.random,
        );
    }

    #sendScout(): number {
        const [scout] = this.#away;
        if (!scout) {
            return 0;
        }
        this.#send(scout, WIRE, 0);
        return scout.trip.lasts;
    }

    #comeBack(): void {
        let late = 0;
        for (const bird of this.#away) {
            this.#send(bird, WIRE, late);
            late += within(away.apart, this.#options.random);
        }
    }

    get #isWatching(): boolean {
        return this.#perched.length + this.#recalled.length > 0;
    }

    #fears(stop: Stop): boolean {
        const { perches } = this.#places;
        const at = stop.at === 'perch' ? perches[stop.perch] : undefined;
        return at !== undefined && this.#options.isFeared(at);
    }

    // As long as one is on a perch, it looks out for what comes near.
    #watch(): void {
        if (this.#endWatch || !this.#isWatching) {
            return;
        }
        this.#endWatch = this.#options.clock.after(away.looks, () => {
            this.#endWatch = undefined;
            for (const bird of this.#perched) {
                if (this.#fears(bird.trip.to)) {
                    this.#send(
                        bird,
                        this.#refuge(bird, this.#freeFor(bird)),
                        0,
                    );
                }
            }
            for (const bird of this.#recalled) {
                if (this.#fears(bird.trip.from)) {
                    this.#send(bird, WIRE, 0);
                }
            }
            this.#watch();
        });
    }

    // One of those who sit still moves a little, then another, later.
    #wait(): void {
        const { clock, random } = this.#options;
        this.#endWait = clock.after(within(data.pastimes, random), () => {
            this.#endWait = undefined;
            const now = this.#now;
            const still = this.here.filter(
                ({ trip, temper }) =>
                    sitsAt(trip.to) && isOver(trip, now) && !temper.isBusy(now),
            );
            still[Math.floor(random() * still.length)]?.temper.pass(now);
            if (this.#birds.length > 0) {
                this.#wait();
            }
        });
    }
}
