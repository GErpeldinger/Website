import { describe, expect, it } from 'vitest';
import {
    doorOf,
    passOver,
    RoofWay,
    seenFrom,
    sizeAt,
    spanOf,
} from '../../../../assets/game/physics/roof_way';
import type { Roof } from '../../../../assets/game/ports/scenery';
import { byCart, byPipe, EYE, further } from './roofs';

const wayOf = (roof: Roof, x = 250): RoofWay => new RoofWay(roof, EYE, x);

describe('what is behind the page', () => {
    it('looks smaller and nearer to the point straight ahead', () => {
        expect(sizeAt(0, EYE)).toBe(1);
        expect(sizeAt(1000, EYE)).toBe(0.5);
        expect(seenFrom(EYE, { x: 700, y: 700, z: 1000 })).toEqual({
            x: 600,
            y: 550,
        });
    });
});

describe('the way onto a roof', () => {
    it('leaves the road from the nearest door', () => {
        expect(doorOf(byPipe, 200)).toBe(200);
        expect(doorOf(byPipe, 0)).toBe(100);
        expect(doorOf(byPipe, 440)).toBe(300);
        expect(doorOf(byPipe, 470)).toBe(600);
        expect(doorOf({ ...byPipe, from: [] }, 470)).toBe(470);
    });

    it('goes through the garden by where he turns', () => {
        const turn = { x: 400, y: 700, z: 300 };
        const way = wayOf({ ...byPipe, turns: [turn] });
        expect(way.top).toBe(3);
        const passed = Array.from({ length: 200 }, (_, at) => way.at(at / 200));
        const nearest = Math.min(
            ...passed.map(({ soles: { x, z } }) =>
                Math.hypot(x - turn.x, z - turn.z),
            ),
        );
        expect(nearest).toBeLessThan(3);
        expect(way.at(1).soles).toEqual(byPipe.foot);
    });

    it('goes no nearer than a step to the ends of the roof', () => {
        expect(spanOf(byPipe)).toEqual({ from: 224, to: 576 });
        expect(spanOf({ ...byPipe, line: [] })).toEqual({ from: 24, to: -24 });
    });

    it('goes through the garden, then by each part, then along the roof to its other end', () => {
        const way = wayOf(byPipe);
        expect(way.top).toBe(3);
        expect(way.at(0)).toEqual({
            soles: { x: 250, y: 700, z: 0 },
            walks: true,
        });
        expect(way.at(1).soles).toEqual(byPipe.foot);
        expect(way.at(3)).toEqual({
            soles: { x: 224, y: 452.8, z: 500 },
            walks: true,
        });
        expect(way.at(4).soles.x).toBe(576);
        expect(way.at(3.5).soles).toEqual({ x: 400, y: 400, z: 500 });
    });

    it('goes along the roof the other way when it gets there by its right end', () => {
        const to = { x: 576, y: 452.8, z: 500 };
        const way = wayOf({
            ...byPipe,
            links: [{ kind: 'walk', line: [byPipe.foot, to], to }],
        });
        expect(way.xAt(2)).toBe(576);
        expect(way.xAt(3)).toBe(224);
        expect(way.partAt(576)).toBe(2);
        expect(way.partAt(400)).toBe(2.5);
    });

    it('goes along the roof to its left end from its middle', () => {
        const to = { x: 400, y: 400, z: 500 };
        const way = wayOf({
            ...byPipe,
            links: [{ kind: 'walk', line: [byPipe.foot, to], to }],
        });
        expect(way.xAt(3)).toBe(224);
    });

    it('is only the garden onto what is no higher than it', () => {
        const flat = { ...byPipe, links: [] };
        expect(wayOf(flat).top).toBe(1);
        expect(wayOf(flat).xAt(1)).toBe(210);
    });

    it('knows how far a point of the roof is, and stays on it', () => {
        const way = wayOf(byPipe);
        expect(way.partAt(224)).toBe(3);
        expect(way.partAt(400)).toBe(3.5);
        expect(way.partAt(900)).toBe(4);
        expect(way.partAt(0)).toBe(3);
        expect(way.xAt(2)).toBe(224);
        expect(way.xAt(9)).toBe(576);
    });

    it('is as wide as nothing where the roof is no wider than he is', () => {
        const line = [
            { x: 200, y: 460, z: 500 },
            { x: 248, y: 460, z: 500 },
        ];
        const way = wayOf({ ...byPipe, line });
        expect(way.partAt(300)).toBe(4);
        expect(way.stepsOf(3, 'walk')).toBeCloseTo(1 / 3);
    });

    it('has him smaller by as much at every step through the garden', () => {
        const way = wayOf(byPipe, 800);
        const sizes = [0, 0.25, 0.5, 0.75, 1].map((part) =>
            sizeAt(way.at(part).soles.z, EYE),
        );
        const ratios = sizes
            .slice(1)
            .map((size, index) => (sizes[index] ?? 0) / size);
        for (const ratio of ratios) {
            expect(ratio).toBeCloseTo(1.5 ** 0.25);
        }
        const { x } = way.at(0.5).soles;
        expect(x).toBeGreaterThan(210);
        expect(x).toBeLessThan(800);
    });

    it('takes the time to walk there, and never so little that he would jump away', () => {
        // 640 px aside and 500 away, at 5 px a step.
        expect(wayOf(byPipe, 850).stepsOf(0, 'walk')).toBeCloseTo(
            Math.hypot(640, 500) / 5,
        );
        // Straight ahead at a run, he would shrink too fast.
        expect(wayOf(byPipe, 210).stepsOf(0, 'run')).toBeCloseTo(500 / 15);
        expect(
            new RoofWay(byPipe, { ...EYE, focal: 100 }, 210).stepsOf(0, 'run'),
        ).toBeCloseTo(Math.log(6) / 0.034);
        expect(wayOf(byPipe).stepsOf(3, 'walk')).toBeCloseTo(352 / 3);
        expect(wayOf(byPipe).stepsOf(3, 'run')).toBeCloseTo(352 / 9);
    });

    it('stays where he is through a garden with no depth', () => {
        const near = {
            ...byPipe,
            foot: { ...byPipe.foot, z: 0 },
        };
        expect(wayOf(near, 310).at(0.25).soles).toEqual({
            x: 285,
            y: 700,
            z: 0,
        });
    });

    it('takes as long both ways, part by part', () => {
        const way = wayOf(byPipe);
        const steps = [0, 1, 2, 3].map((leg) => way.stepsOf(leg, 'walk'));
        const [a = 0, b = 0, c = 0, d = 0] = steps;
        expect(way.secondsOf(0, 4, 'walk')).toBeCloseTo((a + b + c + d) / 60);
        expect(way.secondsOf(4, 0, 'walk')).toBeCloseTo((a + b + c + d) / 60);
        expect(way.secondsOf(0.5, 1.25, 'walk')).toBeCloseTo(
            (a / 2 + b / 4) / 60,
        );
        expect(way.secondsOf(3.25, 3.75, 'walk')).toBeCloseTo(d / 2 / 60);
        expect(way.secondsOf(2, 2, 'walk')).toBe(0);
    });
});

describe('another way that goes on from there', () => {
    const over = (from: Roof, to: Roof, part: number): number | undefined =>
        passOver(
            { roof: from, way: wayOf(from) },
            { roof: to, way: wayOf(to) },
            part,
        );

    it('passes by where he stands on the first roof', () => {
        const { top } = wayOf(byCart);
        const at = over(byCart, further, top);
        expect(at).toBeCloseTo(5, 1);
        expect(over(byCart, further, top + 0.5)).toBeGreaterThan(5);
        expect(over(byCart, further, top + 0.5)).toBeLessThan(6);
    });

    it('passes by him no further than 7 px, and up to its very end', () => {
        const ends = (x: number, y: number, z: number): Roof => ({
            ...byCart,
            links: [
                ...byCart.links.slice(0, 2),
                {
                    kind: 'leap',
                    line: byCart.line,
                    to: { x, y, z },
                    on: 'barn',
                },
            ],
        });
        // The way goes to the right from 790.
        expect(over(ends(783, 480, 600), further, 5)).toBe(5);
        expect(over(ends(782, 480, 600), further, 5)).toBeUndefined();
        // Only its end is this near.
        const last = ends(984, 463, 820);
        const line = [
            { x: 960, y: 463, z: 820 },
            { x: 1008, y: 463, z: 820 },
        ];
        expect(over({ ...last, line }, further, 5)).toBe(7);
        const other = { ...byCart, by: 'porch' };
        expect(over(other, further, 5)).toBeUndefined();
    });

    it('is none by other things, nor back, nor from where it doesn’t pass', () => {
        expect(over(byPipe, further, 3)).toBeUndefined();
        expect(over(further, byCart, 7)).toBeUndefined();
        expect(over(byCart, byCart, 5)).toBeUndefined();
        const aside = {
            ...byCart,
            line: byCart.line.map((at) => ({ ...at, y: 400 })),
        };
        expect(over(aside, further, 5.5)).toBeUndefined();
    });
});
