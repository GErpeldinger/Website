import { describe, expect, it } from 'vitest';
import { diceOf } from '../../../../assets/game/projection/dice';
import {
    joined,
    Pen,
    type Picture,
} from '../../../../assets/game/projection/pen';
import { dotsOf, hullOf, linesOf, penOf } from './picture';

describe('Pen', () => {
    it('puts down a dot in the color it was dipped in', () => {
        const pen = penOf();
        pen.dip('red');
        pen.dot([1, 2, 3], 4, 0.5, 0.25);
        expect(dotsOf(pen.picture())).toEqual([
            {
                at: [1, 2, 3],
                size: 4,
                bright: 0.5,
                heat: 0.25,
                ink: [0xff0000, 1],
            },
        ]);
    });

    it('marks a plant with a color below 0, and a hint with a strength below 0', () => {
        const pen = penOf();
        pen.dip('leaf');
        pen.dot([0, 0, 0], 1, 1, 1);
        pen.hint([1, 2, 3], 4, 0.5);
        expect(dotsOf(pen.picture())).toMatchObject([
            { ink: [-0x00ff00, 0.5] },
            {
                at: [1, 2, 3],
                size: 4,
                bright: 0.5,
                heat: 0.5,
                ink: [-0x00ff00, -1],
            },
        ]);
    });

    it('has dice before any object', () => {
        const pen = new Pen([0, 0, 0], 0, 1, {});
        expect(pen.roll()).toBe(diceOf('')());
    });

    it('refuses a color the scene does not have', () => {
        expect(() => {
            penOf().dip('mauve');
        }).toThrow('The scene has no color "mauve".');
    });

    it('draws a path in the stroke of its role', () => {
        const pen = penOf();
        pen.draw(
            [
                [0, 0, 0],
                [1, 0, 0],
                [1, 1, 5],
            ],
            'detail',
            0.5,
        );
        pen.draw(
            [
                [0, 0, 0],
                [1, 0, 0],
            ],
            'detail',
        );
        const lines = linesOf(pen.picture());
        expect(lines).toHaveLength(3);
        expect(lines[1]).toMatchObject({
            from: [1, 0, 0],
            to: [1, 1, 5],
            size: 1,
        });
        expect(lines[1]?.bright).toBeCloseTo(0.37);
        expect(lines[1]?.heat).toBeCloseTo(0.56);
        expect(lines[2]?.bright).toBeCloseTo(0.74);
    });

    it('covers a surface with triangles from its first corner', () => {
        const pen = penOf();
        const [a, b, c, d] = [
            [0, 0, 0],
            [1, 0, 0],
            [1, 1, 0],
            [0, 1, 0],
        ] as const;
        pen.cover([a, b, c, d], 0.5);
        pen.cover([a, b, c]);
        const hull = hullOf(pen.picture());
        expect(hull.map(({ at }) => at)).toEqual([a, b, c, a, c, d, a, b, c]);
        expect(hull.map(({ glow }) => glow)).toEqual([
            0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0, 0, 0,
        ]);
        expect(hull[0]?.ink).toEqual([0x0000ff, 0]);
    });

    it('starts each object with its own dice, and slides all of it', () => {
        const pen = penOf();
        pen.start('letterbox', 0.5);
        const roll = diceOf('letterbox');
        expect(pen.roll()).toBe(roll());
        pen.dot([1, 1, 1], 1, 1, 1);
        pen.hint([2, 1, 1], 1, 1);
        pen.line([3, 1, 1], [4, 1, 1], [1, 1, 1]);
        pen.cover([
            [5, 1, 1],
            [6, 1, 1],
            [7, 1, 1],
        ]);
        const picture = pen.picture();
        expect(dotsOf(picture).map(({ at }) => at)).toEqual([
            [1.5, 1, 1],
            [2.5, 1, 1],
        ]);
        expect(linesOf(picture)).toMatchObject([
            { from: [3.5, 1, 1], to: [4.5, 1, 1] },
        ]);
        expect(hullOf(picture).map(({ at }) => at[0])).toEqual([5.5, 6.5, 7.5]);
        // One roll for each mark, so that they don't all arrive at once.
        const rolled = [roll(), roll(), roll()].map(Math.fround);
        expect([picture.dots[6], picture.dots[15], picture.lines[9]]).toEqual(
            rolled,
        );
    });
});

describe('joined', () => {
    it('puts one picture after the other, layer by layer', () => {
        const [one, other] = [1, 2].map((n) => ({
            dots: new Float32Array([n]),
            lines: new Float32Array([n, n]),
            hull: new Float32Array([n, n, n]),
        })) as [Picture, Picture];

        expect(joined(one, other)).toEqual({
            dots: new Float32Array([1, 2]),
            lines: new Float32Array([1, 1, 2, 2]),
            hull: new Float32Array([1, 1, 1, 2, 2, 2]),
        });
    });
});
