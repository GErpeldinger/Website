import { describe, expect, it } from 'vitest';
import {
    courseOf,
    farAt,
    litAt,
    passesAt,
    placeOn,
    seatsOf,
    stationsOf,
    type Course,
} from '../../../../../assets/game/hologram/line/course';
import { HOUSE } from '../../../../../assets/game/projection/house';
import { viewOf } from '../../../../../assets/game/projection/view';
import { line, lineScene, lineView } from './line_scene';

const view = lineView();
const course = courseOf(lineScene, line, view, Infinity);
const near = (point: { x: number; y: number }, x: number, y: number): void => {
    expect(point.x).toBeCloseTo(x);
    expect(point.y).toBeCloseTo(y);
};

describe('the way of a jolt', () => {
    it('goes up the pole, then along its first wire, out of the page', () => {
        near(placeOn(course, 0), 900, 600);
        expect(course.top).toBeCloseTo(300);
        near(placeOn(course, 300), 900, 300);
        near(placeOn(course, 400), 800, 300);
        // Just out of the page, not to the end of the wire.
        const end = placeOn(course, course.long).x;
        expect(end).toBeLessThan(-20);
        expect(end).toBeGreaterThan(-70);
    });

    it('ends where the wire does, when the page has all of it', () => {
        const whole = courseOf(
            lineScene,
            line,
            lineView({ center: 1700 }),
            Infinity,
        );
        near(placeOn(whole, whole.long), 100, 300);
    });

    it.each([
        [375, 812, false],
        [1280, 800, false],
        [2560, 1080, false],
        [2560, 480, false],
        [2560, 480, true],
    ])(
        'leaves the page by its edge, over the house, at %d by %d (low: %s)',
        (width, height, isLow) => {
            const low = isLow ? { left: 0, right: 60 } : undefined;
            const { line: own = line } = HOUSE;
            const at = viewOf({ width, height, ground: height, low }, HOUSE);
            const { points } = courseOf(HOUSE, own, at, height);
            expect(points.at(-1)?.x).toBeLessThan(-20);
        },
    );

    it('passes at its end what stands further than the wire goes', () => {
        const whole = lineView({ center: 1700 });
        const short = courseOf(lineScene, line, whole, Infinity);
        expect(farAt(short, 100)).toBeCloseTo(short.long);
        expect(farAt(short, 20)).toBeCloseTo(short.long);
        expect(farAt(short, 1100)).toBeCloseTo(short.long - 1000);
    });

    it('goes on past the very edge it leaves by', () => {
        // One of its points is then just 20 px out.
        const edge = lineView({ center: 580 });
        const { points } = courseOf(lineScene, line, edge, Infinity);
        expect(points.at(-2)?.x).toBe(-20);
    });

    it('starts over the boxes at the foot of the pole, and never under its foot', () => {
        near(placeOn(courseOf(lineScene, line, view, 550), 0), 900, 550);
        near(placeOn(courseOf(lineScene, line, view, 650), 0), 900, 600);
    });

    it('stays on it, wherever it is asked for', () => {
        near(placeOn(course, -10), 900, 600);
        near(placeOn(course, 1e6), placeOn(course, course.long).x, 300);
    });

    it('is where a narrow page has the line', () => {
        const narrow = courseOf(
            lineScene,
            line,
            lineView({ narrow: true }),
            Infinity,
        );
        near(placeOn(narrow, 0), 800, 600);
        const { objects } = lineScene;
        const still = objects.map(({ name, color, shapes }) => ({
            name,
            color,
            shapes,
        }));
        const kept = courseOf(
            { ...lineScene, objects: still },
            line,
            lineView({ narrow: true }),
            Infinity,
        );
        near(placeOn(kept, 0), 900, 600);
    });

    it.each(['pole', 'wire'])('needs a %s', (kind) => {
        const objects = lineScene.objects.map((object) => ({
            ...object,
            shapes: object.shapes.filter((shape) => shape.kind !== kind),
        }));
        const without = { ...lineScene, objects };
        expect(() => courseOf(without, line, view, 0)).toThrow(
            '"line" has no pole or no wire.',
        );
    });

    it('needs the object', () => {
        const without = { ...lineScene, objects: [] };
        expect(() => courseOf(without, line, view, 0)).toThrow(/"line"/);
    });
});

describe('the seats of the birds', () => {
    it('are on the wire, with the size of a metre there', () => {
        const [first, second, ...more] = seatsOf(lineScene, line, view);
        expect(more).toEqual([]);
        near(first ?? { x: 0, y: 0 }, 800, 300);
        near(second ?? { x: 0, y: 0 }, 700, 300);
        expect(first?.metre).toBeCloseTo(100);
    });
});

describe('the places of the figures', () => {
    const seats = seatsOf(lineScene, line, view);
    const places = (
        count: number,
        width = 1000,
        from: Course = course,
    ): number[][] =>
        stationsOf(from, seats, count, { ...view, width }).map(({ x, y }) =>
            [x, y].map(Math.round),
        );

    it('are side by side at the left of the birds, no further apart than needed', () => {
        // The birds start at 700: a figure takes 150 at most.
        expect(places(4)).toEqual([
            [83, 300],
            [233, 300],
            [383, 300],
            [533, 300],
        ]);
        expect(places(6).at(-1)).toEqual([635, 300]);
    });

    it('are over the birds where these leave them no room', () => {
        expect(places(10)).toEqual([
            ...[50, 134, 218, 302, 386, 470, 554, 638].map((x) => [x, 300]),
            [722, 255],
            [806, 255],
        ]);
    });

    it('stay on the wire up to the first bird, and on to the end of the wire', () => {
        const first = { x: 92, y: 300, metre: 100 };
        expect(
            stationsOf(course, [first], 2, view).map(({ y }) => Math.round(y)),
        ).toEqual([300, 255]);
        const whole = courseOf(
            lineScene,
            line,
            lineView({ center: 1683 }),
            Infinity,
        );
        const [last] = stationsOf(whole, seats, 4, view);
        expect(last?.x).toBe(83);
        expect(last?.far).toBeCloseTo(whole.long);
    });

    it('all fit in the page, however little it has', () => {
        expect(places(4, 232).map(([x]) => x)).toEqual([33, 83, 133, 183]);
    });

    it('know how far along the way they are', () => {
        const [first] = stationsOf(course, seats, 4, view);
        near(placeOn(course, first?.far ?? 0), 83, 300);
    });
});

describe('the time of a jolt', () => {
    const { long, top } = course;

    it('passes each point in turn, from the box or from the edge', () => {
        expect(passesAt(course, 'box', 0)).toBe(0);
        expect(passesAt(course, 'box', long / 4)).toBeCloseTo(250);
        expect(passesAt(course, 'edge', long / 4)).toBeCloseTo(750);
        expect(passesAt(course, 'edge', long)).toBe(0);
    });

    it('lights the way behind it, from the box to the edge of the page', () => {
        expect(litAt(course, 'box', 0)).toEqual([0, 0]);
        const [tail, head] = litAt(course, 'box', 500) ?? [];
        expect(head).toBeCloseTo(long / 2);
        expect(tail).toBeCloseTo(long / 2 - 150);
        const [, end] = litAt(course, 'box', 1050) ?? [];
        expect(end).toBeCloseTo(long);
        expect(litAt(course, 'box', 1200)).toBeUndefined();
    });

    it('is over just after its tail is', () => {
        const short = { points: [], top: 0, long: 50 };
        expect(litAt(short, 'box', 4000)).toEqual([50, 50]);
        expect(litAt(short, 'box', 4001)).toBeUndefined();
    });

    it('comes from the edge to the top of the pole, and not down it', () => {
        expect(litAt(course, 'edge', 0)).toEqual([long, long]);
        const [tail, head] = litAt(course, 'edge', 500) ?? [];
        expect(head).toBeCloseTo(long / 2);
        expect(tail).toBeCloseTo(long / 2 + 150);
        const [, end] = litAt(course, 'edge', 800) ?? [];
        expect(end).toBeCloseTo(top);
        expect(litAt(course, 'edge', 950)).toBeUndefined();
    });
});
