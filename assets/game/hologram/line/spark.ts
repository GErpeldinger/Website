import type { Point } from '../../events/game_events';
import { tint } from '../squirrel/pencil';
import data from './line.json';

export interface Inks {
    glow: string;
    core: string;
}

// A point of what is lit, on the canvas, and what is left of its light behind the page's text.
export type Lit = Point & { light: number };

// How wide each stroke is, in px of the page, and how much of it shows at the head.
const STROKES = [
    ['glow', 6, 0.35],
    ['glow', 2.6, 0.8],
    ['core', 1.3, 1],
] as const;

// A jolt of current along these points, from its tail to its head: it jumps from one side of them to the
// other, never twice the same way, and dies away towards the tail.
export const drawSpark = (
    pen: CanvasRenderingContext2D,
    points: readonly Lit[],
    inks: Inks,
    { pixels, random }: { pixels: number; random: () => number },
): void => {
    const jagged = points.map(({ x, y, light }, i) => {
        const next = points[i + 1] ?? { x, y };
        const last = points[i - 1] ?? { x, y };
        const [dx, dy] = [next.x - last.x, next.y - last.y];
        const aside =
            ((i % 2 === 0 ? 1 : -1) * random() * data.jolt.aside * pixels) /
            Math.max(Math.hypot(dx, dy), 1);
        return { x: x - dy * aside, y: y + dx * aside, light };
    });
    pen.lineCap = 'round';
    for (const [ink, width, most] of STROKES) {
        pen.strokeStyle = tint(inks[ink], 0.9);
        pen.lineWidth = width * pixels;
        for (const [i, to] of jagged.entries()) {
            const from = jagged[i - 1];
            if (from) {
                pen.globalAlpha = (most * to.light * i) / (points.length - 1);
                pen.beginPath();
                pen.moveTo(from.x, from.y);
                pen.lineTo(to.x, to.y);
                pen.stroke();
            }
        }
    }
    pen.globalAlpha = 1;
};
