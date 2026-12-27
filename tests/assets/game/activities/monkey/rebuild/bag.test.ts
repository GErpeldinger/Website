import { describe, expect, it } from 'vitest';
import { drawFrom } from '../../../../../../assets/game/activities/monkey/rebuild/bag';

const ITEMS = ['a', 'b', 'c', 'd'] as const;
const turns = (
    count: number,
    seed: number,
    items: readonly [string, ...string[]] = ITEMS,
): string =>
    Array.from({ length: count }, (_, turn) =>
        drawFrom(items, seed, turn),
    ).join('');

describe('what comes up at each turn', () => {
    it('is the first of the list, then each of them once, in an order the seed gives', () => {
        expect(turns(13, 0)).toBe('adcbabdcacbda');
        expect(turns(13, 0.3)).toBe('acbdacadbacdb');
        expect(turns(13, 0.7)).toBe('adbacacdbabcd');
    });

    it('is the same each time it is asked', () => {
        expect(turns(40, 0.42)).toBe(turns(40, 0.42));
    });

    it('never comes twice running, and comes back once all the others have', () => {
        for (let page = 0; page < 200; page++) {
            const seen = turns(41, page / 200);

            expect(seen).not.toMatch(/(.)\1/u);
            for (let start = 1; start < 41; start += 4) {
                expect(
                    seen
                        .slice(start, start + 4)
                        .split('')
                        .toSorted(),
                ).toEqual([...ITEMS]);
            }
        }
    });

    it('takes turns between two, and is always the only one there is', () => {
        expect(turns(8, 0.9, ['a', 'b'])).toBe('abababab');
        expect(turns(3, 0.5, ['a'])).toBe('aaa');
    });

    it('differs from page to page', () => {
        const orders = new Set(
            Array.from({ length: 50 }, (_, page) => turns(5, page / 50)),
        );

        expect(orders.size).toBeGreaterThan(12);
    });
});
