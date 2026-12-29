import { describe, expect, it } from 'vitest';
import {
    gripOn,
    railsOf,
    type Rail,
} from '../../../../assets/game/physics/rails';
import { ledge } from './ledges_fixture';

const railOf = (...args: Parameters<typeof ledge>): Rail => {
    const [rail] = railsOf([ledge(...args)]);
    if (!rail) {
        throw new Error('He can’t hold it.');
    }
    return rail;
};

describe('what he can hold of a piece', () => {
    it('is its top, both hands on it, from end to end', () => {
        const rail = railOf(4, [100, 300, 200]);
        expect(rail).toMatchObject({
            id: 4,
            from: 118,
            to: 282,
            left: 100,
            right: 300,
        });
        expect([100, 200, 300].map(rail.at)).toEqual([300, 300, 300]);
        expect([99, 301].map(rail.at)).toEqual([Infinity, Infinity]);
    });

    it('follows one that leans, and a disc', () => {
        const leaning = railOf(4, [100, 300, 200], { angle: 0.1 });
        expect(leaning.at(250)).toBeGreaterThan(leaning.at(150) + 9);
        const disc = railOf(4, [100, 300, 200, 200], {
            traits: { round: true },
        });
        expect(disc.at(200)).toBe(300);
        expect(disc.at(260)).toBeCloseTo(320);
    });

    it('is where a letter is drawn, not the top of its box', () => {
        const rail = railOf(4, [100, 300, 60, 100], {
            ink: { top: -30, bottom: 40 },
        });
        expect(rail.at(130)).toBe(320);
    });
});

describe('his hands on it', () => {
    const wide = [railOf(1, [100, 300, 200])];
    const xs = (rails: readonly Rail[], x: number, y = 300): number[] =>
        gripOn(rails, 1, { x, y }).hands.map((hand) => hand.x);

    it('stay in the middle of what is under neither of them', () => {
        const thin = [railOf(1, [198, 300, 4])];
        expect(gripOn(thin, 1, { x: 200, y: 297 }).hands).toEqual([
            { x: 200, y: 297 },
            { x: 200, y: 297 },
        ]);
    });

    it('are on the nearest of two edges there', () => {
        const [low, high] = [
            railOf(2, [100, 310, 200]),
            railOf(3, [100, 296, 200]),
        ];
        for (const rails of [
            [low, high],
            [high, low],
        ]) {
            const { hands } = gripOn(rails, 1, { x: 200, y: 300 });
            expect(hands.map(({ y }) => y)).toEqual([296, 296]);
        }
    });

    it('are on both sides of him', () => {
        expect(gripOn(wide, 7, { x: 200, y: 300 })).toEqual({
            id: 7,
            at: { x: 200, y: 300 },
            hands: [
                { x: 182, y: 300 },
                { x: 218, y: 300 },
            ],
        });
    });

    it('are further in when nothing is there', () => {
        expect(xs(wide, 110)).toEqual([101, 128]);
        expect(xs(wide, 290)).toEqual([272, 299]);
        expect(xs([], 110)).toEqual([110, 110]);
    });

    it('are one on each of two letters, as high as each is drawn', () => {
        const letters = railsOf([
            ledge(1, [100, 300, 100]),
            ledge(2, [200, 326, 100]),
            ledge(3, [200, 303, 100]),
        ]);
        expect(gripOn(letters, 1, { x: 200, y: 300 }).hands).toEqual([
            { x: 182, y: 300 },
            { x: 218, y: 303 },
        ]);
    });

    it.each([
        ['26 lower', 326, 218],
        ['27 lower', 327, 200],
        ['6 higher', 294, 218],
        ['7 higher', 293, 200],
    ])('take what is %s, or not', (_much, top, x) => {
        const letters = railsOf([
            ledge(1, [100, 300, 100]),
            ledge(2, [201, top, 100]),
        ]);
        expect(gripOn(letters, 1, { x: 200, y: 300 }).hands[1].x).toBe(x);
    });
});
