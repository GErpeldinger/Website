import { describe, expect, it } from 'vitest';
import {
    edgesOf,
    openWidth,
    spaced,
    type Row,
} from '../../../assets/cards/edges';

const row: Row = {
    names: [70, 60, 100],
    room: { left: 300, right: 300 },
    held: false,
};

describe('the edges of the three cards', () => {
    it('are as far from each other when all are closed', () => {
        expect(edgesOf(undefined, row)).toEqual([-66, -22, 22, 66]);
    });

    it('leave to the left for the left card, to the right for the right one, both ways for the middle one', () => {
        expect(edgesOf(0, row)).toEqual([-142, -22, 22, 66]);
        expect(edgesOf(1, row)).toEqual([-99, -55, 55, 99]);
        expect(edgesOf(2, row)).toEqual([-66, -22, 22, 172]);
    });
});

describe('an open card', () => {
    it('is as wide as its name, with room for its icon', () => {
        expect([0, 1, 2].map((card) => openWidth(card, row))).toEqual([
            120, 110, 150,
        ]);
    });

    it('stops at the side of the page it opens to', () => {
        const near = { ...row, room: { left: 90, right: 110 } };

        expect([0, 1, 2].map((card) => openWidth(card, near))).toEqual([
            68, 92, 88,
        ]);
        expect(openWidth(1, { ...row, room: { left: 110, right: 90 } })).toBe(
            92,
        );
    });
});

describe('the cards in his hands', () => {
    const held = { ...row, held: true };

    it('are closer to each other, and open less wide', () => {
        expect(edgesOf(undefined, held)).toEqual([-48, -16, 16, 48]);
        expect(openWidth(0, held)).toBe(112);
        expect(edgesOf(1, held)).toEqual([-83, -51, 51, 83]);
    });

    it('lean half as far to a side, for his arm to reach', () => {
        expect(edgesOf(0, held)).toEqual([-112, 0, 32, 64]);
        expect(edgesOf(2, held)).toEqual([-64, -32, 0, 142]);
    });

    it('stop at the side of the page too', () => {
        const near = { ...held, room: { left: 90, right: 100 } };
        expect([0, 1, 2].map((card) => openWidth(card, near))).toEqual([
            74, 102, 84,
        ]);
    });
});

describe('the cards the open one pushes', () => {
    it('keep a part of their width', () => {
        const least = [-60.8, -30, 0.8, 31.6];

        expect(spaced([-10, -30, -20, 5], 1, 44)).toEqual(
            least.map((edge) => expect.closeTo(edge) as number),
        );
    });

    it('are pushed from the open one, on both sides', () => {
        expect(spaced([0, 0, 0, 0], 0, 44)).toEqual([
            0,
            expect.closeTo(30.8),
            expect.closeTo(61.6),
            expect.closeTo(92.4),
        ]);
        expect(spaced([0, 0, 0, 0], 2, 44)).toEqual([
            expect.closeTo(-61.6),
            expect.closeTo(-30.8),
            0,
            expect.closeTo(30.8),
        ]);
    });

    it('keep less of it in his hands, where they are narrower', () => {
        expect(spaced([0, 0, 0, 0], 0, 32)[1]).toBeCloseTo(22.4);
    });

    it('stay where they are when they have the room', () => {
        expect(spaced([-66, -22, 22, 66], 1, 44)).toEqual([-66, -22, 22, 66]);
    });
});
