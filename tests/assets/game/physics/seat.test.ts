import { Bodies, Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import type { Edge } from '../../../../assets/game/physics/holds';
import { edgeUnder, seatsUnder } from '../../../../assets/game/physics/seat';

const TOP = 280;

interface Named extends Edge {
    id: string;
}

// A piece whose top is at 280.
const piece = (id: string, x: number, width: number, round = false): Named => {
    const height = round ? width : 40;
    const body = Bodies.rectangle(x, TOP + height / 2, width, height);
    return { id, body, traits: { round } };
};

const under = (pieces: Named[], x: number, y = TOP): string[] =>
    seatsUnder(pieces, { x, y });

describe('what he can sit on', () => {
    it('is the piece under both his hips', () => {
        const link = [piece('link', 500, 100)];
        expect(under(link, 500)).toEqual(['link', 'link']);
        expect(under(link, 541, TOP)).toEqual([]);
        expect(under(link, 539, TOP)).toEqual(['link', 'link']);
        expect(under(link, 459, TOP)).toEqual([]);
        expect(under(link, 461, TOP)).toEqual(['link', 'link']);
    });

    it('is as high as he stands, give or take 6 px', () => {
        const link = [piece('link', 500, 100)];
        expect(under(link, 500, TOP - 6)).toHaveLength(2);
        expect(under(link, 500, TOP + 6)).toHaveLength(2);
        expect(under(link, 500, TOP - 6.1)).toEqual([]);
        expect(under(link, 500, TOP + 6.1)).toEqual([]);
    });

    it('can be two letters side by side, but not one too narrow for him', () => {
        const letters = [piece('l', 490, 14), piece('i', 510, 14)];
        expect(under(letters, 500)).toEqual(['l', 'i']);
        expect(under([piece('l', 500, 14)], 500)).toEqual([]);
    });

    it('is near the top of a disc', () => {
        const photo = [piece('photo', 500, 120, true)];
        expect(under(photo, 500)).toHaveLength(2);
        expect(under(photo, 535)).toEqual([]);
        expect(under(photo, 600)).toEqual([]);
    });

    it('may lean a little', () => {
        const crooked = piece('crooked', 500, 100);
        Body.setAngle(crooked.body, 0.3);
        expect(
            under([crooked], 500, crooked.body.position.y - 20.9),
        ).toHaveLength(2);
        Body.setAngle(crooked.body, 0.7);
        expect(under([crooked], 500, crooked.body.position.y - 26)).toEqual([]);
    });
});

describe('the first edge under him', () => {
    const step = [piece('high', 500, 100), piece('low', 700, 100)];
    const [, low] = step;
    if (low) {
        Body.setPosition(low.body, { x: 700, y: TOP + 50 });
    }

    it.each([
        ['near enough', 500, TOP - 15, TOP],
        ['too far', 500, TOP - 15.1, undefined],
        ['a little over his soles', 500, TOP + 20, TOP],
        ['too far over them', 500, TOP + 20.1, undefined],
        ['under one hip', 559, TOP, TOP],
        ['under the other', 441, TOP, TOP],
        ['beyond them', 561, TOP, undefined],
    ])('is %s', (_what, x, y, top) => {
        expect(edgeUnder(step, { x, y }, 15, 20)).toBe(top);
    });

    it('is flat for a disc, as his feet find it', () => {
        const photo = [piece('photo', 500, 124, true)];
        expect(edgeUnder(photo, { x: 550, y: TOP }, 15, 20)).toBeCloseTo(TOP);
    });

    it('is as high as a piece that leans is under all of him', () => {
        const crooked = piece('crooked', 500, 100);
        Body.setAngle(crooked.body, 0.3);
        const [peak = { x: 0, y: 0 }] = [...crooked.body.vertices].sort(
            (a, b) => a.y - b.y,
        );
        // The body moves its own vertices when it turns.
        const high = peak.y;
        const crest = (x: number): number | undefined =>
            edgeUnder([crooked], { x, y: high }, 60, 20);
        expect(crest(peak.x + 5)).toBeCloseTo(peak.y);
        expect(crest(peak.x + 15)).toBeCloseTo(peak.y);
        // 20 px of him are on each side.
        expect(crest(peak.x + 50)).toBeCloseTo(peak.y + 30 * Math.tan(0.3));

        Body.setAngle(crooked.body, -0.3);
        const right = Math.max(...crooked.body.vertices.map(({ x }) => x));
        expect(crest(right - 60)).toBeCloseTo(
            high + (40 - 40 * Math.sin(0.3)) * Math.tan(0.3),
        );
    });

    it('is not over his soles by more than half of a low piece', () => {
        const line = Bodies.rectangle(500, TOP + 15, 200, 30);
        const low = [{ body: line, traits: { round: false } }];
        expect(edgeUnder(low, { x: 500, y: TOP + 15 }, 15, 20)).toBe(TOP);
        expect(
            edgeUnder(low, { x: 500, y: TOP + 15.1 }, 15, 20),
        ).toBeUndefined();
    });

    it('is not the side of a piece whose top is far over his soles', () => {
        // Its side all but upright, under one hip.
        const letter = piece('letter', 500, 26);
        Body.setAngle(letter.body, 1e-9);
        for (const x of [523, 477]) {
            expect(
                edgeUnder([letter], { x, y: TOP + 35 }, 15, 20),
            ).toBeUndefined();
        }
    });

    it('is the higher of two', () => {
        const [high] = step;
        const near = high && low ? [low, high] : [];
        Body.setPosition(near[0]?.body ?? piece('', 0, 1).body, {
            x: 600,
            y: TOP + 25,
        });
        expect(edgeUnder(near, { x: 550, y: TOP - 2 }, 15, 20)).toBe(TOP);
    });
});
