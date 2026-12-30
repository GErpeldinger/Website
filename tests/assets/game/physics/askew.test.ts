import { describe, expect, it } from 'vitest';
import { leanAtHome } from '../../../../assets/game/physics/askew';
import type { Bounds } from '../../../../assets/game/physics/bodies';

const letter = { width: 60, height: 100, home: { x: 500, y: 300 } };
const intro = { width: 400, height: 90, home: { x: 500, y: 300 } };
const page = (floor: number): Bounds => ({ width: 1000, floor });
const FLOOR = page(700);

describe('how a piece badly put leans at home', () => {
    it('is as thrown when it is small, either way, or upside down', () => {
        for (const lean of [0.4, -0.4, Math.PI]) {
            expect(leanAtHome(letter, lean, FLOOR)).toBeCloseTo(lean);
        }
        expect(leanAtHome(letter, 0, FLOOR)).toBe(0);
    });

    it('moves the ends of a long one by 40 px at most', () => {
        const most = Math.asin(40 / 200);

        expect(leanAtHome(intro, 0.4, FLOOR)).toBeCloseTo(most);
        expect(leanAtHome(intro, -0.4, FLOOR)).toBeCloseTo(-most);
        expect(leanAtHome(intro, 0.1, FLOOR)).toBeCloseTo(0.1);
        expect(leanAtHome(intro, Math.PI, FLOOR)).toBeCloseTo(Math.PI);
        const pole = { ...intro, width: 90, height: 400 };
        expect(leanAtHome(pole, 0.4, FLOOR)).toBeCloseTo(most);
        // As long as the ends may move, whatever the lean.
        const dot = { ...letter, width: 10, height: 10 };
        expect(leanAtHome(dot, 1.5, FLOOR)).toBeCloseTo(1.5);
    });

    it('is not at all where it would come down to his head, 100 px over the floor', () => {
        const down = 50 * Math.cos(0.4) + 30 * Math.sin(0.4);

        expect(leanAtHome(letter, 0.4, page(300 + down + 100.01))).toBeCloseTo(
            0.4,
        );
        expect(leanAtHome(letter, 0.4, page(300 + down + 99.99))).toBe(0);
        // Upside down, it is no lower than upright.
        expect(leanAtHome(letter, Math.PI, page(450))).toBeCloseTo(Math.PI);
        expect(leanAtHome(letter, Math.PI, page(449))).toBe(0);
    });
});

it('leaves as much room for a bigger head', () => {
    const at = (floor: number): number =>
        leanAtHome(letter, Math.PI, { ...page(floor), scale: 1.5 });

    expect(at(500)).toBeCloseTo(Math.PI);
    expect(at(499)).toBe(0);
});
