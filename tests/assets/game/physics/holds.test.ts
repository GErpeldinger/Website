import { Bodies, Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import {
    isBeyond,
    nearestHold,
    type Drawn,
    type Hold,
} from '../../../../assets/game/physics/holds';

const PAGE = 1000;

// A piece with its middle at (x, y).
const piece = (
    x: number,
    y: number,
    width: number,
    height: number,
    { round = false, angle = 0 } = {},
): Drawn => {
    const body = Bodies.rectangle(x, y, width, height);
    Body.setAngle(body, angle);
    return { body, width, traits: { round } };
};

const from = (
    edge: Drawn,
    x: number,
    y: number,
    reach = 1000,
): Hold<Drawn> | undefined => nearestHold([edge], { x, y }, reach, PAGE);

const at = (edge: Drawn, x: number, y = 0): number[] => {
    const hold = from(edge, x, y);
    return hold ? [hold.at.x, hold.at.y] : [];
};

describe('the hold nearest to his hands', () => {
    it('is on the top edge, over or under them', () => {
        expect(at(piece(500, 300, 200, 40), 480)).toEqual([480, 280]);
        expect(at(piece(500, 300, 200, 40), 480, 310)).toEqual([480, 280]);
    });

    it('leaves room for both his hands on it, or is its middle where there is none', () => {
        const wide = piece(500, 300, 200, 40);
        expect(at(wide, 300)).toEqual([418, 280]);
        expect(at(wide, 700)).toEqual([582, 280]);
        const narrow = piece(500, 300, 30, 40);
        expect(at(narrow, 480)).toEqual([500, 280]);
        expect(at(narrow, 520)).toEqual([500, 280]);
    });

    it('keeps him in the page', () => {
        expect(at(piece(0, 300, 200, 40), -50)).toEqual([20, 280]);
        expect(at(piece(1000, 300, 200, 40), 1050)).toEqual([980, 280]);
    });

    it('follows a piece that leans', () => {
        const leaning = piece(500, 300, 200, 40, { angle: 0.5 });
        const [x = 0, y = 0] = at(leaning, 500);
        expect(x).toBe(500);
        // Straight over its middle, half its height away across it.
        expect(y).toBeCloseTo(300 - 20 / Math.cos(0.5), 5);
        const [, lower = 0] = at(leaning, 550);
        expect(lower - y).toBeCloseTo(50 * Math.tan(0.5), 5);
        // Past its highest corner, its short side goes down.
        const { min } = leaning.body.bounds;
        const [, beside = 0] = at(leaning, min.x + 18);
        expect(beside).toBeGreaterThanOrEqual(min.y);
        expect(beside).toBeLessThan(y);
    });

    it('is on the very corner of one that stands on its corner', () => {
        const corners = [
            { x: 500, y: 280 },
            { x: 512, y: 300 },
            { x: 500, y: 320 },
            { x: 488, y: 300 },
        ];
        const diamond = {
            body: Bodies.fromVertices(500, 300, [corners]),
            width: 24,
            traits: { round: false },
        };
        expect(diamond.body.vertices[0]?.x).toBe(500);
        expect(at(diamond, 490)).toEqual([500, 280]);
    });

    it('is nowhere on one that is out of the page', () => {
        expect(from(piece(-80, 300, 100, 40), 20, 280)).toBeUndefined();
    });

    it('is on the rim of a disc, near its top', () => {
        const disc = piece(500, 300, 120, 120, { round: true });
        expect(at(disc, 500)).toEqual([500, 240]);
        const [x = 0, y = 0] = at(disc, 400);
        expect(x).toBe(470);
        expect(y).toBeCloseTo(300 - Math.sqrt(60 ** 2 - 30 ** 2), 5);
        expect(at(disc, 600)[0]).toBe(530);
    });

    it('is within their reach, or there is none', () => {
        const edge = piece(500, 300, 200, 40);
        expect(from(edge, 500, 264, 16)?.away).toBe(16);
        expect(from(edge, 500, 263.9, 16)).toBeUndefined();
        expect(from(edge, 500, 296, 16)?.away).toBe(16);
        // 3 px beside the last place for a hand, 4 px over it.
        expect(from(edge, 585, 276, 16)?.away).toBe(5);
        expect(nearestHold([], { x: 0, y: 0 }, 16, PAGE)).toBeUndefined();
    });

    it('is on the nearest piece', () => {
        const [far, near, farther] = [
            piece(500, 320, 200, 40),
            piece(500, 312, 200, 40),
            piece(500, 325, 200, 40),
        ];
        expect(
            nearestHold([far, near, farther], { x: 500, y: 290 }, 100, PAGE)
                ?.piece,
        ).toBe(near);
    });
});

it('is beyond a distance once further than it', () => {
    const here = { x: 10, y: 20 };
    expect(isBeyond(here, { x: 13, y: 24 }, 5)).toBe(false);
    expect(isBeyond(here, { x: 13, y: 24 }, 4.9)).toBe(true);
    expect(isBeyond(here, { x: 7, y: 16 }, 5)).toBe(false);
});
