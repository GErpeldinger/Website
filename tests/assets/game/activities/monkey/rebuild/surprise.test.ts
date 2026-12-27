import { describe, expect, it } from 'vitest';
import { surpriseOf } from '../../../../../../assets/game/activities/monkey/rebuild/surprise';

const pages = Array.from({ length: 400 }, (_, page) => page / 400);
const drawn = (seed: number, count: number): (string | undefined)[] =>
    Array.from({ length: count }, (_, number) => surpriseOf(seed, number));

describe('what goes wrong in a rebuild', () => {
    it('is nothing the first time', () => {
        for (const seed of pages) {
            expect(surpriseOf(seed, 0)).toBeUndefined();
        }
    });

    it('is a typo only from the third rebuild of a page', () => {
        const second = pages.map((seed) => surpriseOf(seed, 1));
        const third = pages.map((seed) => surpriseOf(seed, 2));

        expect(second).not.toContain('typo');
        expect(second).toContain('crooked');
        expect(third).toContain('typo');
    });

    it('is something about one time in three, the typo the least often', () => {
        const all = pages.flatMap((seed) => drawn(seed, 29).slice(1));
        const share = (name: string): number =>
            all.filter((each) => each === name).length / all.length;

        expect(share('crooked')).toBeCloseTo(1 / 7, 1);
        expect(share('topple')).toBeCloseTo(1 / 7, 1);
        expect(share('typo')).toBeGreaterThan(0.05);
        expect(share('typo')).toBeLessThan(0.09);
    });

    it('is never the same twice running, and is the same for the same place', () => {
        for (const seed of pages.slice(0, 50)) {
            const some = drawn(seed, 40);

            expect(some).toEqual(drawn(seed, 40));
            some.slice(1).forEach((each, before) => {
                if (each !== undefined) {
                    expect(each).not.toBe(some[before]);
                }
            });
        }
    });

    it('is the page’s own', () => {
        // Pinned: another draw would change every rebuild that was ever replayed.
        expect(drawn(0.42, 16)).toMatchInlineSnapshot(`
          [
            undefined,
            undefined,
            "crooked",
            undefined,
            undefined,
            undefined,
            "topple",
            undefined,
            "typo",
            "crooked",
            undefined,
            "topple",
            undefined,
            undefined,
            undefined,
            undefined,
          ]
        `);
        expect(drawn(3, 16)).toMatchInlineSnapshot(`
          [
            undefined,
            "crooked",
            undefined,
            undefined,
            undefined,
            "typo",
            "topple",
            undefined,
            "topple",
            "crooked",
            undefined,
            "typo",
            undefined,
            undefined,
            undefined,
            undefined,
          ]
        `);
    });
});
