import { describe, expect, it } from 'vitest';
import {
    cutOf,
    isWhole,
    type Outline,
} from '../../../../assets/game/motor/cut';

const around = (
    left: number,
    top: number,
    right: number,
    bottom: number,
): Outline => [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
];
const him = { position: { x: 0, y: 0 }, drawn: 1 };

describe('what is in front of him', () => {
    it('is from his middle, in the px he is drawn in', () => {
        const half = { position: { x: 300, y: 500 }, drawn: 0.5 };
        expect(cutOf([around(290, 490, 310, 520)], half, 1)).toEqual([
            around(-20, -20, 20, 40),
        ]);
        // Two px of the page for one of his own.
        expect(cutOf([around(145, 245, 155, 260)], half, 2)).toEqual([
            around(-20, -20, 20, 40),
        ]);
    });

    it('is only what his arms can reach', () => {
        const isCut = (...sides: Parameters<typeof around>): boolean =>
            cutOf([around(...sides)], him, 1).length === 1;
        expect(isCut(-999, -999, 999, 999)).toBe(true);
        expect(isCut(139, 0, 200, 10)).toBe(true);
        expect(isCut(140, 0, 200, 10)).toBe(false);
        expect(isCut(-200, 0, -139, 10)).toBe(true);
        expect(isCut(-200, 0, -140, 10)).toBe(false);
        expect(isCut(0, 139, 10, 200)).toBe(true);
        expect(isCut(0, 140, 10, 200)).toBe(false);
        expect(isCut(0, -200, 10, -139)).toBe(true);
        expect(isCut(0, -200, 10, -140)).toBe(false);
    });
});

describe('whether nothing of him shows', () => {
    it('is so when all of him is behind something', () => {
        expect(isWhole([])).toBe(false);
        expect(isWhole([around(-21, -36, 21, 36)])).toBe(true);
        // A corner of him shows, whichever it is.
        expect(isWhole([around(-19, -36, 21, 36)])).toBe(false);
        expect(isWhole([around(-21, -34, 21, 36)])).toBe(false);
        expect(isWhole([around(-21, -36, 19, 36)])).toBe(false);
        expect(isWhole([around(-21, -36, 21, 34)])).toBe(false);
    });

    it('is so behind two of them too', () => {
        const [left, right] = [around(-21, -36, 5, 36), around(5, -36, 21, 36)];
        expect(isWhole([left, right])).toBe(true);
        expect(isWhole([left])).toBe(false);
    });

    it('is so inside an outline with slanted sides only', () => {
        const leaning = (shift: number): Outline => [
            { x: -60 + shift, y: -40 },
            { x: 20 + shift, y: -40 },
            { x: 60 + shift, y: 40 },
            { x: -20 + shift, y: 40 },
        ];
        // At his head it goes from -57.5 to 22.5, at his feet from -22.5 to 57.5.
        expect(isWhole([leaning(0)])).toBe(true);
        expect(isWhole([leaning(-3)])).toBe(false);
        expect(isWhole([leaning(3)])).toBe(false);
        // Its right side goes from 17 to 100: over him at his head already.
        const [top, bottom] = [-40, 40];
        expect(
            isWhole([
                [
                    { x: -30, y: top },
                    { x: 17, y: top },
                    { x: 100, y: bottom },
                    { x: -30, y: bottom },
                ],
            ]),
        ).toBe(true);
    });

    it('is so by the sides at each height alone, whatever their ends', () => {
        // Its points on both sides are as high as his feet, then as his head.
        for (const y of [35, -35]) {
            const pointed: Outline = [
                { x: -60, y },
                { x: -50, y: -90 },
                { x: 50, y: -90 },
                { x: 60, y },
                { x: 50, y: 90 },
                { x: -50, y: 90 },
            ];
            expect(isWhole([pointed])).toBe(true);
            expect(
                isWhole([pointed.map((at) => ({ ...at, x: at.x + 90 }))]),
            ).toBe(false);
        }
        // A step of it is over his head only.
        expect(
            isWhole([
                [
                    { x: -30, y: -40 },
                    { x: 30, y: -40 },
                    { x: 30, y: 0 },
                    { x: 0, y: 0 },
                    { x: 0, y: 40 },
                    { x: -30, y: 40 },
                ],
            ]),
        ).toBe(false);
    });
});
