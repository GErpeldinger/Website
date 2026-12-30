import { describe, expect, it } from 'vitest';
import type { Edge, Feet, Hands } from '../../../../assets/game/physics/edges';
import { goAlong, linksFrom } from '../../../../assets/game/physics/links';
import { roofEdges } from '../../../../assets/game/physics/roof_edges';
import { secondsOf, type Spot } from '../../../../assets/game/physics/steps';
import { ROOFS } from './roofs';

const line = (
    id: number,
    from: number,
    to: number,
    y: number,
): Edge & { hands: Hands; feet: Feet } => ({
    hands: {
        from,
        to,
        at: () => y,
        grip: (x) => ({
            id,
            at: { x, y },
            hands: [
                { x: x - 18, y },
                { x: x + 18, y },
            ],
        }),
    },
    feet: { from, to, at: () => y, rests: [] },
});
const road: Edge & { feet: Feet } = {
    feet: { from: 28, to: 972, at: () => 700, rests: [] },
};
const onRoad = (x: number): Spot => ({ edge: road, by: 'feet', x });

// What he can do from there, as the kinds of the moves to it.
const kinds = (spot: Spot, edges: Edge[], tall = true): string[] =>
    linksFrom(spot, { edges, road }, { tall, pace: 'run' }).map(({ steps }) =>
        steps.map(({ type }) => type).join(' '),
    );

describe('what leads from one edge to another', () => {
    it('is a leap from the road, under it or a little aside', () => {
        const edge = line(1, 400, 600, 520);
        expect(kinds(onRoad(500), [edge])).toEqual(['leap']);
        expect(kinds(onRoad(100), [edge])).toEqual(['walk leap']);
    });

    it('is nothing too high for a leap, and no tall leap for who wants none', () => {
        expect(kinds(onRoad(500), [line(1, 400, 600, 300)])).toEqual([]);
        const high = line(1, 400, 600, 420);
        expect(kinds(onRoad(500), [high])).toEqual(['leap']);
        expect(kinds(onRoad(500), [high], false)).toEqual([]);
    });

    it('is onto his feet by his hands, or down to the road', () => {
        const edge = line(1, 400, 600, 500);
        expect(kinds({ edge, by: 'hands', x: 500 }, [edge]).toSorted()).toEqual(
            ['drop', 'rise'],
        );
        expect(kinds({ edge, by: 'feet', x: 500 }, [edge])).toEqual(['lower']);
    });

    it('costs more than twice as much for a leap twice as long', () => {
        const cost = (y: number): number =>
            Math.min(
                ...linksFrom(
                    onRoad(500),
                    { edges: [line(1, 400, 600, y)], road },
                    { tall: true, pace: 'run' },
                ).map(({ steps }) => secondsOf(steps)),
            );
        // From his hands up, at 621.
        expect(cost(421) - 0.3).toBeGreaterThan(2 * (cost(521) - 0.3));
    });
});

// Each thing he can do from there: what, where to, and how long it takes him.
const all = (spot: Spot, edges: Edge[], tall = true): string[] => {
    const named = (edge: Edge): string =>
        edge === road ? 'the road' : `edge ${String(edges.indexOf(edge) + 1)}`;
    return linksFrom(spot, { edges, road }, { tall, pace: 'run' }).map(
        ({ spot: { edge, by, x }, steps }) =>
            `${steps.map(({ type, ...step }) => ('soles' in step && type === 'drop' ? 'drop on it' : type)).join(' ')} to ${named(edge)} by his ${by} at ${x.toFixed(0)}: ${secondsOf(steps).toFixed(3)} s`,
    );
};
const under = (edge: Edge, x: number): Spot => ({ edge, by: 'hands', x });
const onto = (edge: Edge, x: number): Spot => ({ edge, by: 'feet', x });

describe('the moves he has the choice of, and what they cost him', () => {
    // His hands are at 621 on the road: 79 px over his soles.
    it('are leaps from the road, straight up, aside and high', () => {
        const up = (
            from: number,
            to: number,
            y: number,
            tall = true,
        ): string[] => all(onRoad(500), [line(1, from, to, y)], tall);
        expect({
            low: up(400, 600, 650),
            'as low as he takes': up(400, 600, 674),
            'too low': up(400, 600, 675),
            'twice himself': up(400, 600, 481, false),
            'one more': up(400, 600, 480, false),
            'one more, tall': up(400, 600, 480),
            'on his right': up(700, 900, 560),
            'on his left': up(100, 300, 560),
            'wide, on his right': up(520, 1000, 560),
        }).toMatchSnapshot();
    });

    it('are reaches and springs from a hold, along it first if need be', () => {
        const from = line(1, 400, 600, 400);
        const to = (
            left: number,
            right: number,
            y: number,
            x = 500,
        ): string[] => all(under(from, x), [from, line(2, left, right, y)]);
        expect({
            'just over': to(400, 600, 370),
            'just under': to(400, 600, 440),
            'as near as nothing': to(400, 600, 403),
            'a little further': to(400, 600, 404),
            'out of his arms, up': to(400, 600, 270),
            'too high': to(400, 600, 255),
            'a long fall': to(400, 600, 540),
            'too long a fall': to(400, 600, 541),
            'on the right': to(700, 900, 380),
            'on the right, from its left end': to(700, 900, 380, 400),
            'on the left, over': to(100, 300, 330),
            'all the way along': to(620, 700, 400, 400),
        }).toMatchSnapshot();
    });

    it('are none to the hold he has already', () => {
        const edge = line(1, 100, 900, 500);
        expect(all(under(edge, 200), [edge])).toMatchInlineSnapshot(`
          [
            "rise to edge 1 by his feet at 200: 1.100 s",
            "drop to the road by his feet at 200: 0.902 s",
          ]
        `);
        expect(all(onto(edge, 200), [edge])).toMatchInlineSnapshot(`
          [
            "lower to edge 1 by his hands at 200: 1.100 s",
          ]
        `);
    });

    it('are the drops onto what is under his hands', () => {
        const from = line(1, 400, 600, 300);
        const to = (
            left: number,
            right: number,
            y: number,
            x = 500,
        ): string[] =>
            all(under(from, x), [from, line(2, left, right, y)]).filter(
                (each) => each.includes('drop on it to edge'),
            );
        expect({
            'at his feet': to(400, 600, 379),
            'a pixel under': to(400, 600, 380),
            'a fall': to(400, 600, 519),
            'a long one': to(400, 600, 520),
            'from its end': to(600, 800, 450),
            'past its end': to(601, 800, 450),
            'from its other end': to(200, 400, 450),
            'past its other end': to(200, 399, 450),
        }).toMatchSnapshot();
    });

    it('are a drop to the road only where he lands on nothing before it', () => {
        const from = line(1, 400, 600, 300);
        const past = (
            left: number,
            right: number,
            y = 450,
            x = 500,
        ): string[] =>
            all(under(from, x), [
                from,
                { feet: line(2, left, right, y).feet },
            ]).filter((each) => each.includes('to the road'));
        expect({
            'nothing under him': past(700, 800),
            'just beside him': past(533, 600),
            'under one of his feet': past(532, 600),
            'on his other side': past(400, 467),
            'under the other': past(400, 468),
            'nearer that end': past(480, 560, 450, 540),
            'to neither end of what he holds': past(410, 590),
            'as far as its end': past(433, 700),
            'as far as the other end': past(300, 567),
            'at his feet': past(480, 560, 379),
            'a pixel under': past(480, 560, 380),
        }).toMatchSnapshot();
    });

    it('are a drop from his feet only to the road, and from low', () => {
        const down = (y: number): string[] =>
            all(onto(line(1, 400, 600, y), 420), []).filter((each) =>
                each.startsWith('drop'),
            );
        expect(down(602)).toMatchInlineSnapshot(`
          [
            "drop to the road by his feet at 420: 0.863 s",
          ]
        `);
        expect(down(601)).toEqual([]);
        const [upper, lower] = [line(1, 400, 600, 400), line(2, 400, 600, 450)];
        expect(
            all(onto(upper, 500), [upper, lower]).filter((each) =>
                each.startsWith('drop'),
            ),
        ).toEqual([]);
    });

    it('turn him over where he has room for it', () => {
        const wide = line(1, 400, 600, 300);
        const [hands, feet] = [
            {
                ...wide,
                feet: { from: 500, to: 560, at: (): number => 300, rests: [] },
            },
            { ...line(1, 500, 560, 300), feet: wide.feet },
        ];
        const turns = (spot: Spot): string[] =>
            all(spot, [spot.edge]).filter((each) => /lower|rise/.test(each));
        expect({
            'up, along it first': turns(under(hands, 410)),
            'down, along it first': turns(onto(feet, 410)),
        }).toMatchSnapshot();
        // One he only holds, and one he only stands on.
        expect(turns(under({ hands: wide.hands }, 500))).toEqual([]);
        expect(turns(onto({ feet: wide.feet }, 500))).toEqual([]);
        expect(
            all(onRoad(500), [{ feet: line(1, 400, 600, 520).feet }]),
        ).toEqual([]);
    });

    it('are only its own from a roof: the page is far in front of it', () => {
        const [barn] = roofEdges(ROOFS, []);
        const near = line(1, 300, 500, 420);
        expect(
            barn && kinds({ edge: barn, by: 'feet', x: 400 }, [near], false),
        ).toEqual(['roof']);
    });

    it('have nothing to do with a roof behind him', () => {
        const [barn] = roofEdges(ROOFS, []);
        const hold = line(1, 210, 390, 340);
        expect(barn && all(under(hold, 300), [hold, barn])).toEqual(
            all(under(hold, 300), [hold]),
        );
        expect(barn && all(onto(hold, 300), [hold, barn])).toEqual(
            all(onto(hold, 300), [hold]),
        );
    });
});

describe('going along an edge', () => {
    it('is a walk on his feet, and hand over hand under it', () => {
        const edge = line(1, 100, 700, 500);
        expect(goAlong({ edge, by: 'feet', x: 200 }, 200)).toEqual([]);
        expect(goAlong({ edge, by: 'feet', x: 200 }, 300)).toMatchObject([
            { type: 'walk', x: 300 },
        ]);
        const reaches = goAlong({ edge, by: 'hands', x: 200 }, 400);
        expect(reaches.length).toBeGreaterThan(1);
        expect(new Set(reaches.map(({ type }) => type))).toEqual(
            new Set(['reach']),
        );
        expect(reaches.at(-1)).toMatchObject({ to: { at: { x: 400 } } });
    });
});
