import { clamp, lerp } from '../../projection/vector';
import data from './line.json';

// A place where a swallow can be: its feet, how long a metre is there, and how much of its tail hangs under
// them, which is all of it unless it says so.
export type Seat = Readonly<{
    x: number;
    y: number;
    metre: number;
    hangs?: number;
}>;

// Where they can go on this page, which may not have every perch of the scene.
export interface Places {
    width: number;
    seats: readonly Seat[];
    perches: readonly (Seat | undefined)[];
    // Over the forest, too far to be seen.
    beyond: readonly Seat[];
}

// Where one is or goes: its seat on the wire, a perch, out of the page by a side, or over the forest. One that
// changes its mind leaves from where it is in the air.
export type Stop =
    | Readonly<{ at: 'wire' }>
    | Readonly<{ at: 'perch'; perch: number }>
    | Readonly<{ at: 'side'; isLeft: boolean; high: number }>
    | Readonly<{ at: 'beyond'; way: number }>
    | Readonly<{ at: 'air'; place: Seat }>;

export interface Trip {
    from: Stop;
    to: Stop;
    since: number;
    lasts: number;
}

const { out, bounce, rise, ground } = data.flight;

export const endOf = ({ since, lasts }: Trip): number => since + lasts;

export const isOver = (trip: Trip, now: number): boolean => now >= endOf(trip);

export const sitsAt = ({ at }: Stop): boolean =>
    at === 'wire' || at === 'perch';

// That stop on the page, for the swallow of that seat.
export const placeOf = (
    stop: Stop,
    seat: number,
    { width, seats, perches, beyond }: Places,
): Seat | undefined => {
    const own = seats[seat];
    switch (stop.at) {
        case 'wire':
            return own;
        case 'perch':
            return perches[stop.perch];
        case 'beyond':
            return beyond[stop.way];
        case 'air':
            return stop.place;
        case 'side':
            return (
                own && {
                    x: stop.isLeft ? -out : width + out,
                    y: own.y - stop.high,
                    metre: own.metre,
                }
            );
    }
};

interface Flown extends Seat {
    facing: 1 | -1;
    // On its belly. It is upright as it takes off, and as it lands.
    flies: boolean;
}

// Straight in the scene: what is far moves less on the page.
const between = (a: Seat, b: Seat, part: number): Seat => {
    const [near, far] = [1 / a.metre, 1 / b.metre];
    const depth = lerp(near, far, part);
    return {
        x: lerp(a.x * near, b.x * far, part) / depth,
        y: lerp(a.y * near, b.y * far, part) / depth,
        metre: 1 / depth,
        hangs: lerp(a.hangs ?? 1, b.hangs ?? 1, part),
    };
};

// Where it is on its way from one place to the other.
export const flown = (
    { from, to, since, lasts }: Trip,
    [start, end]: readonly [Seat, Seat],
    now: number,
): Flown => {
    const part = clamp((now - since) / lasts, 0, 1);
    const [leaves, lands] = [sitsAt(from), sitsAt(to)];
    const { sin, PI } = Math;
    // It slows as it comes near, and gathers speed as it leaves.
    const far = lands ? (1 - part) ** 2 : part ** 2;
    const isShort = leaves && lands;
    const way = isShort ? part * part * (3 - 2 * part) : lands ? 1 - far : far;
    const at = between(start, end, way);
    // It bounds as swallows do, or goes over in one.
    const up = isShort
        ? sin(part * PI) * rise
        : sin(part * PI * 3) * bounce * far;
    return {
        ...at,
        y: at.y - up * at.metre,
        facing: end.x < start.x ? -1 : 1,
        flies: Math.min(leaves ? part : 1, lands ? 1 - part : 1) > ground,
    };
};
