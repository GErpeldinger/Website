import { describe, expect, it } from 'vitest';
import type {
    Edge,
    Feet,
    Hands,
    RoofEdge,
} from '../../../../assets/game/physics/edges';
import { roofEdges } from '../../../../assets/game/physics/roof_edges';
import {
    alongRoof,
    backDown,
    onwardTo,
    outOf,
    upOnto,
} from '../../../../assets/game/physics/roof_links';
import type { Link } from '../../../../assets/game/physics/steps';
import { BY_PIPE, FURTHER, ROOFS } from './roofs';

type OnRoof = Edge & { roof: RoofEdge; feet: Feet };
const [barn, cart, last] = roofEdges(ROOFS, []) as [OnRoof, OnRoof, OnRoof];

const road = {
    feet: { from: 28, to: 972, at: (): number => 700, rests: [] },
};
const onRoad = (x: number): Parameters<typeof upOnto>[0] => ({
    edge: road,
    by: 'feet',
    x,
});
const seconds = ({ steps }: Link): number[] =>
    steps.map((step) => Math.round(step.seconds * 1000) / 1000);

describe('along a roof', () => {
    it('he goes to a part of the way, unless he is there', () => {
        const { way } = barn.roof;
        expect(alongRoof(barn.roof, 224, 400, 'walk')).toEqual([
            {
                type: 'roof',
                id: BY_PIPE,
                part: 3.5,
                seconds: way.secondsOf(3, 3.5, 'walk'),
            },
        ]);
        expect(alongRoof(barn.roof, 400, 410, 'walk')).toEqual([]);
        expect(alongRoof(barn.roof, 410, 400, 'walk')).toEqual([]);
        expect(alongRoof(barn.roof, 400, 411, 'walk')).toHaveLength(1);
    });
});

describe('the way onto a roof', () => {
    it('is by the nearest door, then a part after the other', () => {
        const [link] = upOnto(onRoad(400), barn, road, 'walk');
        expect(link?.spot).toEqual({ edge: barn, by: 'feet', x: 224 });
        expect(link?.steps).toMatchObject([
            { type: 'walk', x: 300 },
            { type: 'roof', id: BY_PIPE, part: 1 },
            { type: 'roof', id: BY_PIPE, part: 2 },
            { type: 'roof', id: BY_PIPE, part: 3 },
        ]);
        expect(link && seconds(link)).toMatchInlineSnapshot(`
          [
            0.556,
            1.693,
            1.049,
            1.5,
          ]
        `);
    });

    it('is from the road only', () => {
        const other = { ...road };
        expect(
            upOnto({ edge: other, by: 'feet', x: 400 }, barn, road, 'walk'),
        ).toEqual([]);
    });
});

describe('the way down from a roof', () => {
    it('is back by where he came, to the door nearest to the middle', () => {
        const [link] = backDown(
            { edge: barn, by: 'feet', x: 400 },
            road,
            'run',
        );
        expect(link?.spot).toEqual({ edge: road, by: 'feet', x: 600 });
        expect(link?.steps).toMatchObject([
            { type: 'roof', id: BY_PIPE, part: 0 },
        ]);
        expect(link && seconds(link)).toMatchInlineSnapshot(`
          [
            2.584,
          ]
        `);
    });

    it('is no matter of an edge of the page', () => {
        expect(backDown(onRoad(400), road, 'run')).toEqual([]);
    });
});

describe('the way from a roof to the next', () => {
    it('is what is left of the way there, from where it passes by him', () => {
        const [link] = onwardTo(
            { edge: cart, by: 'feet', x: 800 },
            last,
            'run',
        );
        expect(link?.spot.edge).toBe(last);
        expect(link?.spot.x).toBeCloseTo(984);
        expect(link?.steps).toMatchObject([
            { type: 'roof', id: FURTHER, part: 7 },
        ]);
        expect(link && seconds(link)).toMatchInlineSnapshot(`
          [
            0.586,
          ]
        `);
    });

    it('is none to one it doesn’t lead to', () => {
        expect(
            onwardTo({ edge: barn, by: 'feet', x: 400 }, last, 'run'),
        ).toEqual([]);
    });
});

describe('the way out of the picture', () => {
    const line = (
        from: number,
        to: number,
        y: number,
    ): Edge & {
        hands: Hands;
        feet: Feet;
    } => ({
        hands: {
            from,
            to,
            at: () => y,
            grip: (x) => ({
                id: 1,
                at: { x, y },
                hands: [
                    { x: x - 18, y },
                    { x: x + 18, y },
                ],
            }),
        },
        feet: { from: from + 5, to: to - 5, at: () => y - 1, rests: [] },
    });
    const out = (to: ReturnType<typeof line>, x = 400): Link[] =>
        outOf({ edge: barn, by: 'feet', x }, barn.feet, to, 'walk');

    it('is a leap to an edge over him, by his hands', () => {
        const to = line(300, 500, 300);
        const [link, ...others] = out(to);
        expect(others).toEqual([]);
        expect(link?.spot).toMatchObject({ edge: to, by: 'feet' });
        expect(link?.steps.at(-1)).toMatchObject({
            type: 'out',
            taken: true,
            to: { id: 1 },
            soles: { y: 299 },
        });
        expect(link && seconds(link)).toMatchInlineSnapshot(`
          [
            2.992,
          ]
        `);
    });

    it('is a leap onto his feet, on one under him', () => {
        const [link] = out(line(300, 500, 640));
        expect(link?.steps.at(-1)).toMatchObject({ type: 'out', taken: false });
        expect(link && seconds(link)).toMatchInlineSnapshot(`
          [
            2.476,
          ]
        `);
    });

    it('starts along the roof, where the leap is the shortest', () => {
        const [link] = out(line(560, 800, 300), 230);
        expect(link?.steps.map(({ type }) => type)).toEqual(['roof', 'out']);
        expect(link?.spot.x).toBeGreaterThanOrEqual(565);
        expect(link && seconds(link)).toMatchInlineSnapshot(`
          [
            1.056,
            3.565,
          ]
        `);
    });

    it('starts from the very end of the roof too', () => {
        const from = (to: number): Link | undefined =>
            outOf(
                { edge: barn, by: 'feet', x: 536 },
                { ...barn.feet, from: 536, to },
                line(865, 960, 300),
                'walk',
            )[0];
        expect(from(591)).toBeUndefined();
        expect(from(592)).toBeDefined();
    });

    it('is none to what is too high or too far aside', () => {
        expect(out(line(300, 500, 70))).toEqual([]);
        expect(out(line(880, 999, 300))).toEqual([]);
        expect(out(line(-400, -90, 300))).toEqual([]);
        expect(out(line(800, 999, 300))).toHaveLength(1);
        expect(out(line(-400, -40, 300))).toHaveLength(1);
    });
});
