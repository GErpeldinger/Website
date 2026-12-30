import { describe, expect, it } from 'vitest';
import {
    alongWire,
    drawPole,
    drawWire,
} from '../../../../../assets/game/projection/shapes/wire';
import type { Wire } from '../../../../../assets/game/projection/scene';
import { dotsOf, hullOf, linesOf, penOf } from '../picture';

const wire: Wire = { from: [0, 4, 2], to: [10, 6, 2], sag: 0.5 };

describe('alongWire', () => {
    it('goes from one end to the other, lowest under the middle of the two', () => {
        expect(alongWire(wire, 0)).toEqual([0, 4, 2]);
        expect(alongWire(wire, 1)).toEqual([10, 6, 2]);
        expect(alongWire(wire, 0.5)).toEqual([5, 4.5, 2]);
        expect(alongWire(wire, 0.25)).toEqual([2.5, 4.125, 2]);
    });
});

describe('drawWire', () => {
    it('draws it in one line, in the role it has', () => {
        const pen = penOf();
        drawWire(pen, { ...wire, role: 'fine' });
        const lines = linesOf(pen.picture());

        expect(lines).toHaveLength(26);
        expect(lines[0]?.from).toEqual([0, 4, 2]);
        expect(lines[12]?.to[1]).toBeCloseTo(4.5);
        expect(lines[25]?.to).toEqual([10, 6, 2]);
        expect(lines[0]?.size).toBeCloseTo(0.8);
        expect(dotsOf(pen.picture())).toHaveLength(0);
    });
});

describe('drawPole', () => {
    it('stands on its foot, and hides what is behind', () => {
        const pen = penOf();
        drawPole(pen, { foot: [3, 1, 2], height: 5, radius: 0.5 });
        const picture = pen.picture();

        expect(linesOf(picture)).toMatchObject([
            { from: [2.5, 1, 2], to: [2.5, 6, 2] },
            { from: [3.5, 1, 2], to: [3.5, 6, 2] },
        ]);
        expect(hullOf(picture)).toHaveLength(6);
    });
});
