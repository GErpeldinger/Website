import { describe, expect, it } from 'vitest';
import {
    drawSign,
    drawText,
} from '../../../../../assets/game/projection/shapes/lettering';
import { HOUSE } from '../../../../../assets/game/projection/house';
import { hullOf, linesOf, penOf, printOf } from '../picture';

describe('drawText', () => {
    it('writes one letter after the other, as tall as asked', () => {
        const pen = penOf();
        drawText(pen, { text: '66', at: [1, 2, 3], height: 0.6 });
        const lines = linesOf(pen.picture());
        const half = lines.length / 2;
        const ys = lines.flatMap(({ from, to }) => [from[1], to[1]]);
        expect(Math.min(...ys)).toBeCloseTo(2);
        expect(Math.max(...ys)).toBeCloseTo(2.6);
        lines.slice(0, half).forEach(({ from }, i) => {
            expect((lines[half + i]?.from[0] ?? 0) - from[0]).toBeCloseTo(
                0.61 * 0.95,
            );
        });
        expect(lines[0]).toMatchObject({ size: 1.5, heat: 1 });
        expect(lines[0]?.bright).toBeCloseTo(1.15);
    });

    it('leaves the room of a letter it does not have', () => {
        const xs = (text: string): number[] => {
            const pen = penOf();
            drawText(pen, { text, at: [0, 0, 0], height: 6 });
            return linesOf(pen.picture()).map(({ from }) => from[0]);
        };
        expect(xs('?6')).toEqual(xs('66').slice(-xs('6').length));
    });

    it('has every letter the scene writes', () => {
        for (const { shapes } of HOUSE.objects) {
            for (const shape of shapes) {
                for (const text of 'text' in shape ? shape.text : '') {
                    const pen = penOf();
                    drawText(pen, { text, at: [0, 0, 0], height: 1 });
                    expect(linesOf(pen.picture()).length, text).toBeGreaterThan(
                        0,
                    );
                }
            }
        }
    });
});

describe('drawSign', () => {
    it.each(['6', '666'])('fits %s in its plate, in front of it', (text) => {
        const pen = penOf();
        drawSign(pen, { text, box: [-1, 0.2, 1, 0.7], at: [5, 1, 2] });
        const picture = pen.picture();
        expect(hullOf(picture).every(({ at }) => at[2] === 2)).toBe(true);
        const letters = linesOf(picture).slice(4);
        const xs = letters.flatMap(({ from, to }) => [from[0], to[0]]);
        expect(Math.min(...xs)).toBeCloseTo(4.07);
        expect(Math.max(...xs)).toBeCloseTo(5.93);
        const ys = letters.flatMap(({ from, to }) => [from[1], to[1]]);
        expect(Math.min(...ys) - 1.2).toBeCloseTo(1.7 - Math.max(...ys));
        expect(letters[0]?.from[2]).toBeCloseTo(1.98);
        expect(printOf(picture)).toMatchSnapshot();
    });
});
