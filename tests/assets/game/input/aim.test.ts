import { describe, expect, it } from 'vitest';
import { aimAt } from '../../../../assets/game/input/aim';

// A 1000 by 800 screen, scrolled 200 px down: the middle is (500, 600) on the page.
const view = { x: 0, y: 200, width: 1000, height: 800 };

describe('aimAt', () => {
    it('answers the middle of the view when no piece is in it', () => {
        expect(aimAt(view, [])).toEqual({ x: 500, y: 600 });
    });

    it('answers the centre of the piece nearest the middle', () => {
        const near = { x: 400, y: 650 };

        expect(
            aimAt(view, [{ x: 100, y: 300 }, near, { x: 900, y: 900 }]),
        ).toEqual(near);
    });

    it('measures the distance on both axes', () => {
        const farUp = { x: 500, y: 300 };
        const farSide = { x: 800, y: 600 };
        const diagonal = { x: 600, y: 700 };

        expect(aimAt(view, [farUp, farSide, diagonal])).toEqual(diagonal);
        expect(aimAt(view, [diagonal, farSide, farUp])).toEqual(diagonal);
    });

    it('keeps the first of two pieces at the same distance', () => {
        const first = { x: 400, y: 600 };

        expect(aimAt(view, [first, { x: 600, y: 600 }])).toEqual(first);
    });

    it('ignores a piece whose centre is outside the view', () => {
        const inside = { x: 50, y: 250 };

        expect(
            aimAt(view, [
                { x: 500, y: 199 },
                { x: 500, y: 1001 },
                { x: -1, y: 600 },
                { x: 1001, y: 600 },
                inside,
            ]),
        ).toEqual(inside);
    });

    it('counts a centre on the edge of the view as inside', () => {
        expect(aimAt(view, [{ x: 0, y: 200 }])).toEqual({ x: 0, y: 200 });
        expect(aimAt(view, [{ x: 1000, y: 1000 }])).toEqual({
            x: 1000,
            y: 1000,
        });
    });
});
