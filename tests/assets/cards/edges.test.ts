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

describe('the cards the open one pushes', () => {
    it('keep a part of their width', () => {
        const least = [-60.8, -30, 0.8, 31.6];

        expect(spaced([-10, -30, -20, 5], 1)).toEqual(
            least.map((edge) => expect.closeTo(edge) as number),
        );
    });

    it('are pushed from the open one, on both sides', () => {
        expect(spaced([0, 0, 0, 0], 0)).toEqual([
            0,
            expect.closeTo(30.8),
            expect.closeTo(61.6),
            expect.closeTo(92.4),
        ]);
        expect(spaced([0, 0, 0, 0], 2)).toEqual([
            expect.closeTo(-61.6),
            expect.closeTo(-30.8),
            0,
            expect.closeTo(30.8),
        ]);
    });

    it('stay where they are when they have the room', () => {
        expect(spaced([-66, -22, 22, 66], 1)).toEqual([-66, -22, 22, 66]);
    });
});
