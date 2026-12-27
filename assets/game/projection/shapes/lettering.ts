import type { Pen } from '../pen';
import type { Rectangle } from '../scene';
import { add, closed, segments, type Point, type Polygon } from '../vector';
import font from './glyphs.json';

// A stroke font on a grid of 4 by 6: letters are light too, so they are lines like the rest.
// Each stroke is written as its points: "0,6 2,0 4,6".
const glyphs: Partial<Record<string, string[]>> = font;
const TALL = 6;
const ADVANCE = 6.1;
const GAP = 2.1;

interface Lettering {
    text: string;
    at: Point;
    height: number;
    // The width of a letter, 1 being the grid's own proportions.
    wide?: number;
    width?: number;
    bright?: number;
}

export const drawText = (
    pen: Pen,
    { text, at, height, wide = 0.95, width = 1.5, bright = 1.15 }: Lettering,
): void => {
    const unit = height / TALL;
    Array.from(text).forEach((letter, i) => {
        for (const stroke of glyphs[letter] ?? []) {
            const points = stroke.split(' ').map((point) => {
                const [x = 0, y = 0] = point.split(',').map(Number);
                return add(at, [(i * ADVANCE + x) * unit * wide, y * unit, 0]);
            });
            for (const [from, to] of segments(points)) {
                pen.line(from, to, [width, bright, 1]);
            }
        }
    });
};

// A plate: a dark panel, a frame, and letters as wide as it allows.
export const drawSign = (
    pen: Pen,
    {
        text,
        box: [left, bottom, right, top],
        at,
    }: { text: string; box: Rectangle; at: Point },
): void => {
    const plate = (forward: number): Polygon => [
        add(at, [left, bottom, -forward]),
        add(at, [right, bottom, -forward]),
        add(at, [right, top, -forward]),
        add(at, [left, top, -forward]),
    ];
    pen.cover(plate(0));
    const frame = plate(0.01);
    for (const [from, to] of segments(closed(frame))) {
        pen.line(from, to, [0.8, 0.5, 0.6]);
    }
    const height = (top - bottom) * 0.68;
    const width = right - left;
    drawText(pen, {
        text,
        at: add(at, [left + width * 0.035, (bottom + top - height) / 2, -0.02]),
        height,
        wide:
            (width * 0.93) / ((text.length * ADVANCE - GAP) * (height / TALL)),
        width: 1.2,
        bright: 1.16,
    });
};
