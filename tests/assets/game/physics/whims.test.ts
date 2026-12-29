import { describe, expect, it } from 'vitest';
import type { RoofEdge } from '../../../../assets/game/physics/edges';
import { roofEdges } from '../../../../assets/game/physics/roof_edges';
import { costOf } from '../../../../assets/game/physics/whims';
import { ROOFS } from './roofs';

const [barn, cart] = roofEdges(ROOFS, []).map(({ roof }) => roof) as [
    RoofEdge,
    RoofEdge,
];
const MOODS = Array.from({ length: 200 }, (_, at) => 1 + at / 200);
type Asking = Parameters<typeof costOf>[2]['asking'];
const costs = (roof: RoofEdge | undefined, asking: Asking = {}): number[] =>
    MOODS.map(
        (mood) =>
            costOf(3, 5, { asking: { tall: true, mood, ...asking }, roof }) ??
            Infinity,
    );

describe('what a link costs him', () => {
    it('is what it takes when he feels like nothing, and for the first one', () => {
        const none = { asking: { tall: true }, roof: undefined };
        expect(costOf(3, 5, none)).toBe(1);
        const first = { asking: { tall: true, mood: 1.3 }, roof: undefined };
        expect(costOf(undefined, 5, first)).toBe(1);
    });

    it('is a tenth more or less by his mood, the same all along a trip', () => {
        const all = costs(undefined);
        expect(Math.min(...all)).toBeGreaterThanOrEqual(0.9);
        expect(Math.min(...all)).toBeLessThan(0.91);
        expect(Math.max(...all)).toBeLessThanOrEqual(1.1);
        expect(Math.max(...all)).toBeGreaterThan(1.09);
        expect(costs(undefined)).toEqual(all);
    });

    it('is another one for another link', () => {
        const by = (from: number, to: number): number | undefined =>
            costOf(from, to, {
                asking: { tall: true, mood: 1.4 },
                roof: undefined,
            });
        expect(new Set([by(1, 2), by(2, 1), by(1, 3), by(2, 2)]).size).toBe(4);
    });

    // The same trip is the same game, played again from its seed.
    it('never changes for the same mood', () => {
        const asking = { tall: true, mood: 1.4 };
        const all = [
            [0, 1],
            [1, 0],
            [7, 2],
        ].map(([from = 0, to = 0]) =>
            costOf(from, to, { asking, roof: undefined })?.toFixed(3),
        );
        expect(all).toMatchInlineSnapshot(`
          [
            "1.091",
            "0.959",
            "1.000",
          ]
        `);
    });

    it('is up to 18 % more or less for a way onto a roof', () => {
        const all = costs(barn);
        expect(Math.min(...all)).toBeLessThan(0.84);
        expect(Math.min(...all)).toBeGreaterThanOrEqual(0.82);
        expect(Math.max(...all)).toBeGreaterThan(1.16);
        expect(Math.max(...all)).toBeLessThanOrEqual(1.18);
    });

    it('has him take another way than the last one, up to 40 % longer', () => {
        const again = Math.min(...costs(cart, { last: 'cart' }));
        const another = Math.max(...costs(barn, { last: 'cart' }));
        expect(again / another).toBeGreaterThanOrEqual(1.4);
        expect(again / another).toBeLessThan(1.5);
        expect(
            costOf(3, 5, { asking: { tall: true, last: 'cart' }, roof: cart }),
        ).toBeCloseTo(2.015, 2);
    });

    it('is no way at all by hops and leaps under reduced motion', () => {
        const calm = { asking: { tall: false, mood: 1.3, last: 'barn 1' } };
        expect(costOf(3, 5, { ...calm, roof: cart })).toBeUndefined();
        expect(costOf(3, 5, { ...calm, roof: barn })).toBe(1);
        // Up a pipe, then along an edge.
        const { links } = barn.roof;
        const walk = cart.roof.links.filter(({ kind }) => kind === 'walk');
        const both = { ...barn.roof, links: [...links, ...walk] };
        expect(costOf(3, 5, { ...calm, roof: { ...barn, roof: both } })).toBe(
            1,
        );
        expect(costOf(3, 5, { asking: {}, roof: cart })).toBeUndefined();
    });
});
