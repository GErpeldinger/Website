import { describe, expect, it } from 'vitest';
import {
    boxOf,
    edgeSpot,
    type Box,
    type Stuck,
} from '../../../../assets/game/physics/edge';

const bounds = { width: 1000, floor: 700 };
const letter = { width: 60, height: 100 };
const link = { width: 100, height: 40 };
const intro = { width: 350, height: 90 };
type Size = typeof letter;
const DEGREE = Math.PI / 180;

// Draws these numbers, then the last of them again.
const drawing = (...draws: number[]): (() => number) => {
    let last = 0;
    return () => (last = draws.shift() ?? last);
};
// It leans by 25 degrees to the right, the least there is.
const least = (): (() => number) => drawing(0.5, 0);

const stuck = (
    size: Size,
    side: -1 | 1,
    filled: Box[] = [],
    page = bounds,
    random = least(),
): Stuck => {
    const found = edgeSpot(size, side, page, filled, random);
    if (!found) {
        throw new Error('There is no room for it.');
    }
    return found;
};
const planted = (...given: Parameters<typeof stuck>): Box =>
    stuck(...given).box;

// Whether a point of the page is on the piece.
const covers = (
    { width, height }: Size,
    { spot }: Stuck,
    x: number,
    y: number,
): boolean => {
    const cos = Math.cos(spot.angle);
    const sin = Math.sin(spot.angle);
    const across = (x - spot.x) * cos + (y - spot.y) * sin;
    const down = (y - spot.y) * cos - (x - spot.x) * sin;
    return Math.abs(across) <= width / 2 && Math.abs(down) <= height / 2;
};

it('measures the box round a piece, turned either way or upside down', () => {
    const upright = { left: 70, right: 130, top: 150, bottom: 250 };
    expect(boxOf(letter, { x: 100, y: 200, angle: 0 })).toEqual(upright);
    const over = boxOf(letter, { x: 100, y: 200, angle: Math.PI });
    expect(over.left).toBeCloseTo(70);
    expect(over.bottom).toBeCloseTo(250);

    const right = boxOf(letter, { x: 100, y: 200, angle: 0.22 });
    expect(boxOf(letter, { x: 100, y: 200, angle: -0.22 })).toEqual(right);
    expect(right.right - right.left).toBeCloseTo(
        60 * Math.cos(0.22) + 100 * Math.sin(0.22),
    );
    expect(right.bottom - right.top).toBeCloseTo(
        60 * Math.sin(0.22) + 100 * Math.cos(0.22),
    );
});

describe('a piece stuck in the side', () => {
    it.each<[string, Size, number, -1 | 1]>([
        ['a letter', letter, 0, 1],
        ['a letter, steep', letter, 1, -1],
        ['a narrow letter, steep', { width: 30, height: 100 }, 1, 1],
        ['a link', link, 0, -1],
        ['a link, steep', link, 1, 1],
        ['the intro', intro, 0, 1],
        ['the intro, steep', intro, 1, -1],
    ])(
        'has a fifth of it gone, and says where it is cut: %s',
        (_what, size, draw, side) => {
            const page = { width: 1000, floor: 1000 };
            const it = stuck(size, side, [], page, drawing(0.5, draw));
            const edge = side === 1 ? 1000 : 0;
            const { left, right, top, bottom } = it.box;

            let all = 0;
            let gone = 0;
            for (let x = left; x < right; x++) {
                for (let y = top; y < bottom; y++) {
                    if (covers(size, it, x, y)) {
                        all++;
                        gone +=
                            side === 1 ? Number(x > edge) : Number(x < edge);
                    }
                }
            }
            expect(gone / all).toBeGreaterThan(0.18);
            expect(gone / all).toBeLessThan(0.22);

            const cut: number[] = [];
            for (let y = top; y < bottom; y += 0.1) {
                if (covers(size, it, edge, y)) {
                    cut.push(y);
                }
            }
            const [first = 0] = cut;
            const last = cut.at(-1) ?? 0;
            expect(it.at.x).toBe(edge);
            expect(it.at.y).toBeCloseTo((first + last) / 2, 0);
            expect(Math.abs(it.span - (last - first))).toBeLessThan(0.3);
            expect(it.box).toEqual(boxOf(size, it.spot));
            expect(bottom).toBe(900);
        },
    );

    it('leans by 25 to 50 degrees, one way or the other, as drawn', () => {
        const angle = (...draws: number[]): number =>
            stuck(letter, 1, [], bounds, drawing(...draws)).spot.angle / DEGREE;

        expect(angle(0.5, 0)).toBeCloseTo(25);
        expect(angle(0.5, 0.4)).toBeCloseTo(35);
        expect(angle(0.5, 1)).toBeCloseTo(50);
        expect(angle(0.49, 1)).toBeCloseTo(-50);
    });

    it('goes up until it covers nothing, with 4 px to spare', () => {
        const { top } = planted(letter, 1);
        const over = (bottom: number): Box => ({
            left: 900,
            right: 990,
            top: bottom - 20,
            bottom,
        });

        expect(planted(letter, 1).bottom).toBe(600);
        expect(planted(letter, 1, [over(top - 4)]).bottom).toBe(600);
        expect(planted(letter, 1, [over(top - 3)]).bottom).toBeLessThan(
            top - 23 - 3,
        );
        // Under it is no matter from 4 px.
        const under = { ...over(700), top: 604 };
        expect(planted(letter, 1, [under]).bottom).toBe(600);
        expect(planted(letter, 1, [{ ...under, top: 603 }]).bottom).toBe(590);
    });

    it('may touch what is beside it', () => {
        const { left } = planted(letter, 1);
        const before = { left: 0, right: left, top: 500, bottom: 700 };
        expect(planted(letter, 1, [before]).bottom).toBe(600);
        expect(
            planted(letter, 1, [{ ...before, right: left + 1 }]).bottom,
        ).toBeLessThan(500);

        const { right } = planted(letter, -1);
        const after = { left: right, right: 1000, top: 500, bottom: 700 };
        expect(planted(letter, -1, [after]).bottom).toBe(600);
        expect(
            planted(letter, -1, [{ ...after, left: right - 1 }]).bottom,
        ).toBeLessThan(500);
    });
});

describe('the room it needs', () => {
    const box = boxOf(letter, { x: 0, y: 0, angle: 25 * DEGREE });

    it('is under the top, and short of the other side', () => {
        const low = { width: 1000, floor: 100 + 2 * box.bottom + 8 };
        expect(planted(letter, 1, [], low).top).toBeCloseTo(8);
        const lower = { ...low, floor: low.floor - 1 };
        expect(edgeSpot(letter, 1, lower, [], least())).toBeUndefined();

        const { left } = planted(letter, 1);
        const narrow = { width: 1000 - left + 0.001, floor: 700 };
        expect(edgeSpot(letter, 1, narrow, [], least())).toBeDefined();
        const narrower = { ...narrow, width: narrow.width - 1 };
        expect(edgeSpot(letter, 1, narrower, [], least())).toBeUndefined();
        expect(edgeSpot(letter, -1, narrow, [], least())).toBeDefined();
        expect(edgeSpot(letter, -1, narrower, [], least())).toBeUndefined();
    });

    it('is less when it leans less, which it does rather than not fit', () => {
        // Too low for the intro, steep.
        const page = { width: 1000, floor: 360 };
        const { spot } = stuck(intro, 1, [], page, drawing(0, 1));

        expect(spot.angle / DEGREE).toBeCloseTo(-25);
    });
});

it('leaves the room he walks in under it, as big as he is', () => {
    const lowest = (scale: number): number =>
        planted(letter, 1, [], { ...bounds, scale } as typeof bounds).bottom;

    expect(lowest(1)).toBeCloseTo(600);
    expect(lowest(1.5)).toBeCloseTo(550);
});
