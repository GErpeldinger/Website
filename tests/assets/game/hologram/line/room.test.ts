import { describe, expect, it } from 'vitest';
import {
    meets,
    over,
    under,
    widened,
    type Box,
} from '../../../../../assets/game/hologram/line/room';

const box = (
    left: number,
    top: number,
    right: number,
    bottom: number,
): Box => ({ left, top, right, bottom });
const thing = { left: 100, right: 200, high: 20 };

describe('the room there is around the line', () => {
    it('is taken by what overlaps, and not by what only touches', () => {
        const a = box(10, 10, 20, 20);
        expect(meets(a, box(19, 19, 30, 30))).toBe(true);
        expect(meets(a, box(0, 0, 11, 11))).toBe(true);
        for (const beside of [
            box(20, 10, 30, 20),
            box(0, 10, 10, 20),
            box(10, 20, 20, 30),
            box(10, 0, 20, 10),
        ]) {
            expect(meets(a, beside)).toBe(false);
        }
    });

    it('is less where a thing may open', () => {
        expect(widened({ ...box(50, 1, 60, 2), opens: 7 })).toEqual(
            box(43, 1, 67, 2),
        );
    });
});

describe('what stands over the line', () => {
    it('stands right on it', () => {
        expect(over(thing, 300, [], [])).toBe(280);
        expect(over(thing, 300, [box(0, 0, 100, 400)], [])).toBe(280);
        // On a whole pixel.
        expect(over(thing, 300.4, [], [])).toBe(280);
    });

    it('climbs over what the line has there already, one after the other', () => {
        const birds = box(150, 285, 250, 310);
        const figure = box(150, 262, 190, 283);
        expect(over(thing, 300, [birds], [])).toBe(261);
        // Whichever is told first.
        expect(over(thing, 300, [figure, birds], [])).toBe(238);
        expect(over(thing, 300, [birds, figure], [])).toBe(238);
    });

    it('has no room where the page has something', () => {
        const birds = box(150, 285, 250, 310);
        const card = box(180, 200, 260, 270);
        expect(over(thing, 300, [], [card])).toBe(280);
        expect(over(thing, 300, [birds], [card])).toBeUndefined();
        expect(over(thing, 285, [], [card])).toBeUndefined();
    });
});

describe('what hangs under it', () => {
    it('hangs right there, or as low as it takes', () => {
        expect(under(thing, 300, [])).toBe(304);
        expect(under(thing, 300.4, [])).toBe(304);
        const card = box(180, 280, 260, 310);
        const text = box(90, 320, 120, 340);
        expect(under(thing, 300, [card])).toBe(314);
        expect(under(thing, 300, [text, card])).toBe(344);
    });
});
