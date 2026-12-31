import { describe, expect, it } from 'vitest';
import {
    ontoRoof,
    onwardFrom,
    outOf,
    stillAt,
} from '../../../../assets/game/physics/courses';
import type { Out } from '../../../../assets/game/physics/steps';
import type { RoofSpot } from '../../../../assets/game/physics/ways';
import type { Roofs } from '../../../../assets/game/ports/scenery';
import { BY_CART, BY_PIPE, EYE, FURTHER, ROOFS, byCart, byPipe } from './roofs';

const out: Out = {
    type: 'out',
    to: {
        id: 1,
        at: { x: 400, y: 300 },
        hands: [
            { x: 382, y: 300 },
            { x: 418, y: 300 },
        ],
    },
    soles: { x: 400, y: 300 },
    taken: true,
};

describe('the course onto a roof', () => {
    it('starts at the door, where he is as big as on the road', () => {
        const course = ontoRoof(ROOFS, BY_PIPE, 50);
        expect(course?.parts).toBe(4);
        expect(course?.at(0)).toEqual({
            x: 100,
            y: 700,
            size: 1,
            z: 0,
            walks: true,
        });
        expect(course?.stepsOf(3, 'walk')).toBeCloseTo(352 / 3);
    });

    it('shows him as he lands on the page', () => {
        const course = ontoRoof(ROOFS, BY_PIPE, 50);
        const { x, y, size, z } = course?.at(1) ?? {};
        expect(z).toBe(500);
        expect(size).toBeCloseTo(1 / 1.5);
        expect(x).toBeCloseTo(500 - 290 / 1.5);
        expect(y).toBeCloseTo(400 + 300 / 1.5);
    });

    it('gives his hands and his feet from his middle, as he climbs', () => {
        const shown = ontoRoof(ROOFS, BY_PIPE, 50)?.at(1);
        expect(shown).toMatchObject({ pose: 'shin', walks: false });
        const { hands, feet } = shown?.limbs ?? { hands: [], feet: [] };
        // Down his sides, and on the floor.
        expect(hands).toEqual([
            { x: -16, y: expect.closeTo(21) as number },
            { x: 16, y: expect.closeTo(21) as number },
        ]);
        expect(feet).toEqual([
            { x: -7, y: expect.closeTo(35) as number },
            { x: 7, y: expect.closeTo(35) as number },
        ]);
    });

    it('is none to a roof there isn’t', () => {
        expect(ontoRoof(ROOFS, 'none', 50)).toBeUndefined();
    });
});

describe('the course from a roof to the next', () => {
    it('is on the way there', () => {
        expect(
            onwardFrom(ROOFS, { roof: BY_CART, part: 5 }, FURTHER),
        ).toBeCloseTo(5, 1);
        expect(
            onwardFrom(ROOFS, { roof: BY_PIPE, part: 3 }, FURTHER),
        ).toBeUndefined();
        expect(
            onwardFrom(ROOFS, { roof: 'none', part: 3 }, FURTHER),
        ).toBeUndefined();
        expect(
            onwardFrom(ROOFS, { roof: BY_CART, part: 5 }, 'none'),
        ).toBeUndefined();
    });
});

describe('the course out of the picture', () => {
    it('is one part, and ends as big as on the page', () => {
        const course = outOf(ROOFS, { roof: BY_PIPE, part: 3.5 }, out);
        expect(course?.parts).toBe(1);
        expect(course?.at(0).pose).toBe('climb');
        expect(course?.at(0).x).toBeCloseTo(500 - 100 / 1.5);
        const end = course?.at(1);
        expect(end?.size).toBe(1);
        expect(end?.x).toBeCloseTo(400);
        expect(end?.limbs?.hands[0].x).toBeCloseTo(-18);
        expect(course?.stepsOf(0, 'run')).toBeGreaterThan(60);
        expect(course?.stepsOf(0, 'run')).toBe(course?.stepsOf(0, 'walk'));
    });

    it('is none before he is on the roof, nor from one there isn’t, nor out of his reach', () => {
        expect(outOf(ROOFS, { roof: BY_PIPE, part: 2.9 }, out)).toBeUndefined();
        expect(outOf(ROOFS, { roof: BY_PIPE, part: 3 }, out)).toBeDefined();
        expect(outOf(ROOFS, { roof: 'none', part: 3 }, out)).toBeUndefined();
        const high = { ...out, to: { ...out.to, at: { x: 400, y: 0 } } };
        expect(outOf(ROOFS, { roof: BY_PIPE, part: 3 }, high)).toBeUndefined();
    });
});

describe('where he is once the picture has changed', () => {
    // The same barn in a picture half as wide, by a pipe at its other end.
    const NARROW: Roofs = {
        eye: EYE,
        all: [
            byCart,
            {
                ...byPipe,
                by: 'barn 2',
                line: byPipe.line.map(({ x, y, z }) => ({ x: x / 2, y, z })),
                links: byPipe.links.map((link) => ({
                    ...link,
                    to: { x: 276, y: 452.8, z: 500 },
                })),
            },
        ],
    };
    const at = (roofs: Roofs, spot?: RoofSpot): number =>
        (spot && ontoRoof(roofs, spot.roof, 0)?.at(spot.part).x) ?? NaN;

    it('is as far on his way, wherever that is among the others', () => {
        const spot = { roof: BY_PIPE, part: 1.5 };
        const all = [...ROOFS.all].reverse();
        expect(stillAt(ROOFS, spot, { eye: EYE, all })).toBe(spot);
    });

    it('is the same place of the roof by another way, when his is gone', () => {
        const by2 = 'barn by barn 2';
        for (const [part, x, place] of [
            [3, 224, 4],
            [3.5, 400, 3.5],
            [4, 576, 3],
        ] as const) {
            const spot = { roof: BY_PIPE, part };
            expect(at(ROOFS, spot)).toBeCloseTo(500 + (x - 500) / 1.5);
            const now = stillAt(ROOFS, spot, NARROW);
            expect(now?.roof).toBe(by2);
            expect(now?.part).toBeCloseTo(place);
        }
    });

    it('is nowhere when the roof is gone, or his way before he got there', () => {
        const all = [byCart];
        const on = { roof: BY_PIPE, part: 3 };
        expect(stillAt(ROOFS, on, { eye: EYE, all })).toBeUndefined();
        const under = { roof: BY_PIPE, part: 2.9 };
        expect(stillAt(ROOFS, under, NARROW)).toBeUndefined();
        const none = { roof: 'none', part: 3 };
        expect(stillAt(ROOFS, none, NARROW)).toBeUndefined();
    });
});
