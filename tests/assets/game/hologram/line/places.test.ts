import { describe, expect, it } from 'vitest';
import {
    courseOf,
    placeOn,
    seatsOf,
} from '../../../../../assets/game/hologram/line/course';
import {
    aroundBirds,
    clearSeats,
    stationsOf,
    topOfWords,
} from '../../../../../assets/game/hologram/line/places';
import type { Box } from '../../../../../assets/game/hologram/line/room';
import { line, lineScene, lineView } from './line_scene';

const view = lineView();
const course = courseOf(lineScene, line, view, Infinity);
const seats = seatsOf(lineScene, line, view) ?? [];
const box = (
    left: number,
    top: number,
    right: number,
    bottom: number,
): Box => ({ left, top, right, bottom });

describe('the box around the birds', () => {
    it('has all of them, from their heads to their tails', () => {
        const { left, top, right, bottom } = aroundBirds(seats);
        expect([left, right]).toEqual([680, 820]);
        expect(top).toBeCloseTo(255);
        expect(bottom).toBeCloseTo(322.5);
    });

    it('is no smaller than a finger or an eye can point at', () => {
        expect(aroundBirds([{ x: 50, y: 90, metre: 10 }])).toEqual(
            box(38, 76.875, 62, 100.875),
        );
    });
});

describe('the seats of the birds on a page', () => {
    const first = (...page: Box[]): number | undefined => {
        const x = clearSeats(lineScene, line, view, page)[0]?.x;
        return x === undefined ? undefined : Math.round(x);
    };

    it('are their own where the page has nothing', () => {
        expect(first()).toBe(800);
        expect(first(box(0, 0, 600, 300), box(820, 0, 900, 900))).toBe(800);
    });

    it('are as near to them as something of the page lets them be, on either side', () => {
        expect(first(box(600, 0, 690, 300))).toBe(825);
        expect(first(box(815, 0, 1000, 300))).toBe(775);
        expect(first(box(600, 0, 700, 300), box(870, 0, 900, 300))).toBe(825);
    });

    it('go left when there is no more wire before the pole', () => {
        expect(first(box(740, 0, 800, 300))).toBe(700);
    });

    it('are their own where nothing is clear', () => {
        expect(first(box(0, 0, 1000, 900))).toBe(800);
        // Four metres is the furthest they go.
        expect(first(box(280, 0, 1000, 300))).toBe(800);
        expect(first(box(420, 0, 1000, 300))).toBe(400);
        expect(first(box(419, 0, 1000, 300))).toBe(800);
    });

    it('leave the pole free, and are none where that leaves no wire', () => {
        const past = { ...line, seats: [3, 3.9] } satisfies typeof line;
        const seats = clearSeats(lineScene, past, view, []);
        expect(seats.map(({ x }) => Math.round(x))).toEqual([775, 865]);
        const all = box(0, 0, 1000, 900);
        expect(clearSeats(lineScene, past, view, [all])).toEqual([]);
    });
});

describe('the places of the figures', () => {
    const places = (
        count: number,
        { width = 1000, page = [] as Box[], high = 20 } = {},
    ): number[][] =>
        stationsOf(course, aroundBirds(seats), { count, high }, page, {
            ...view,
            width,
        }).map(({ x, box: { top } }) => [x, top].map(Math.round));

    it('are side by side at the left of the birds, no further apart than needed', () => {
        // The birds start at 680: a figure takes 150 at most.
        expect(places(4)).toEqual([
            [83, 280],
            [233, 280],
            [383, 280],
            [533, 280],
        ]);
        expect(places(6).at(-1)).toEqual([617, 280]);
    });

    it('are over the birds where these leave them no room', () => {
        expect(places(10)).toEqual([
            ...[50, 134, 218, 302, 386, 470, 554, 638].map((x) => [x, 280]),
            [722, 231],
            [806, 231],
        ]);
    });

    it('all hang under the wire when the page has something where one would be', () => {
        const text = box(100, 200, 200, 281);
        expect(places(4, { page: [text] }).map(([, y]) => y)).toEqual([
            304, 304, 304, 304,
        ]);
        expect(
            places(4, { page: [box(0, 200, 160, 310)] }).map(([, y]) => y),
        ).toEqual([314, 314, 304, 304]);
        // Under the birds too, and further apart: each has a plate.
        expect(places(10, { page: [text] })).toEqual([
            ...[56, 152, 248, 344, 440, 536, 632].map((x) => [x, 304]),
            ...[728, 824].map((x) => [x, 327]),
            [920, 304],
        ]);
    });

    it('all fit in the page, however little it has', () => {
        expect(places(4, { width: 232 }).map(([x]) => x)).toEqual([
            33, 83, 133, 183,
        ]);
    });

    it('know the room they take, and how far along the way they are', () => {
        const [first] = stationsOf(
            course,
            aroundBirds(seats),
            { count: 4, high: 20 },
            [],
            view,
        );
        expect(first?.box).toEqual({
            left: 8,
            right: 158,
            top: 280,
            bottom: 300,
        });
        expect(placeOn(course, first?.far ?? 0).x).toBeCloseTo(83);
    });
});

describe('the place of what the birds say', () => {
    const birds = box(680, 255, 820, 322);
    const words = { left: 600, right: 900, high: 27 };
    const figure = box(590, 230, 670, 251);

    it('is right over them, or over the figures there', () => {
        expect(topOfWords(words, birds, [], [])).toBe(224);
        expect(topOfWords(words, birds, [figure], [])).toBe(199);
    });

    it('is under them where the page has something, and under the figures there', () => {
        const card = box(850, 100, 950, 230);
        expect(topOfWords(words, birds, [], [card])).toBe(326);
        expect(topOfWords(words, birds, [figure], [card])).toBe(326);
        const low = box(590, 310, 670, 331);
        expect(topOfWords(words, birds, [low], [card])).toBe(335);
        expect(
            topOfWords(words, birds, [low], [card, box(890, 340, 950, 350)]),
        ).toBe(354);
    });
});
