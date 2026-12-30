import type { Line, Scene } from '../../projection/scene';
import { clamp } from '../../projection/vector';
import type { View } from '../../projection/view';
import type { Seat } from './trips';
import { farAt, placeOn, seatsOf, type Course } from './course';
import data from './line.json';
import { meets, over, under, type Box, type Thing } from './room';

// The least size of what a visitor points at, in px.
const LEAST = 24;

const around = (
    all: readonly number[],
    before: number,
    after: number,
): readonly [from: number, to: number] => {
    const [from, to] = [Math.min(...all) - before, Math.max(...all) + after];
    const more = Math.max(0, LEAST - (to - from)) / 2;
    return [from - more, to + more];
};

// Around the birds on those seats, and no smaller than what a finger or an eye can point at.
export const aroundBirds = (seats: readonly Seat[]): Box => {
    const { metre } = seats[0] ?? { metre: 0 };
    const { high } = data.bird;
    const xs = seats.map(({ x }) => x);
    const ys = seats.map(({ y }) => y);
    const [left, right] = around(xs, metre / 5, metre / 5);
    const [top, bottom] = around(ys, high * metre, (high * metre) / 2);
    return { left, top, right, bottom };
};

// Where the birds sit, as near to their own seats as the page leaves them clear. On these where it never does.
export const clearSeats = (
    scene: Scene,
    line: Line,
    view: View,
    page: readonly Box[],
): Seat[] => {
    const { step, most } = data.aside;
    for (let aside = 0; aside <= most; aside += step) {
        for (const way of [aside, -aside]) {
            const seats = seatsOf(scene, line, view, way);
            if (seats) {
                const birds = aroundBirds(seats);
                if (!page.some((each) => meets(birds, each))) {
                    return seats;
                }
            }
        }
    }
    return seatsOf(scene, line, view) ?? [];
};

// How many figures there are, and how high the highest is.
interface Figures {
    count: number;
    high: number;
}

// Its part of the page, before it is known whether it is over the wire, whose height there is `line`.
interface Slot {
    x: number;
    far: number;
    thing: Thing;
    line: number;
}

// Where a figure stands: its middle, the room it takes, how far along the course it is, and whether it hangs
// under the wire.
export interface Station {
    x: number;
    isUnder: boolean;
    far: number;
    box: Box;
}

// Side by side from the page's left edge to the birds, at least that far apart, but all in the page.
const slotsOf = (
    course: Course,
    birds: Box,
    { count, high }: Figures,
    { width }: View,
    least: number,
): Slot[] => {
    const { most, margin, trees } = data.figure;
    const step = Math.min(
        clamp((birds.left - 2 * margin) / count, least, most),
        (width - margin - trees) / count,
    );
    return Array.from({ length: count }, (_, i) => {
        const left = margin + step * i;
        const x = left + step / 2;
        const far = farAt(course, x);
        const thing = { left, right: left + step, high };
        return { x, far, thing, line: placeOn(course, far).y };
    });
};

const stationOf = (
    { x, far, thing }: Slot,
    top: number,
    isUnder: boolean,
): Station => {
    const { left, right, high } = thing;
    return { x, far, isUnder, box: { left, top, right, bottom: top + high } };
};

// Where the figures stand: over the wire, and over the birds where these leave them no room. They all hang
// under it when the page has something where one would be, further apart, as each has a dark plate there.
export const stationsOf = (
    course: Course,
    birds: Box,
    figures: Figures,
    page: readonly Box[],
    view: View,
): Station[] => {
    const { least, plate } = data.figure;
    const standing = slotsOf(course, birds, figures, view, least).flatMap(
        (slot) => {
            const top = over(slot.thing, slot.line, [birds], page);
            return top === undefined ? [] : [stationOf(slot, top, false)];
        },
    );
    return standing.length === figures.count
        ? standing
        : slotsOf(course, birds, figures, view, plate).map((slot) =>
              stationOf(
                  slot,
                  under(slot.thing, slot.line, [birds, ...page]),
                  true,
              ),
          );
};

// The top of what says how many birds there are: right over them, or over the figures that are there. Under
// them all when the page has something there.
export const topOfWords = (
    thing: Thing,
    birds: Box,
    figures: readonly Box[],
    page: readonly Box[],
): number =>
    over(thing, birds.top - data.gap, figures, page) ??
    under(thing, birds.bottom, [...figures, ...page]);
