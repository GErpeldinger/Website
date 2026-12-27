import type { Material } from '../materials';
import type { Pen, Role } from '../pen';
import type { Box, Pair } from '../scene';
import {
    add,
    between,
    mix,
    segments,
    steps,
    type Point,
    type Polygon,
} from '../vector';
import { drawFace } from './face';

// A box seen from the front. With an `edge`, the side and the top or bottom that the eye sees too.
export const drawBox = (
    pen: Pen,
    {
        corners: [x0, y0, z0, x1, y1, z1],
        role,
        material,
    }: { corners: Box; role: Role; material: Material },
): void => {
    const front: Polygon = [
        [x0, y0, z0],
        [x1, y0, z0],
        [x1, y1, z0],
        [x0, y1, z0],
    ];
    drawFace(pen, { corners: front, material });
    pen.draw([...front, front[0]], role);
    if (role !== 'edge') {
        return;
    }
    const x = between(x0, pen.eye[0], Infinity) ? x0 : x1;
    const y = between(y1, -Infinity, pen.eye[1]) ? y1 : y0;
    const side: Polygon = [
        [x, y0, z0],
        [x, y0, z1],
        [x, y1, z1],
        [x, y1, z0],
    ];
    pen.draw(side, 'detail');
    pen.draw(
        [
            [x0, y, z1],
            [x1, y, z1],
        ],
        'detail',
    );
    pen.cover(side);
};

// Overlapping tiles seen edge-on, along a rake, a hip or a ridge.
export const drawRake = (
    pen: Pen,
    {
        from,
        to,
        count,
        height,
    }: { from: Point; to: Point; count: number; height: number },
): void => {
    const thick: Point = [0, height * 1.12, 0];
    const thin: Point = [0, height * 0.82, 0];
    for (let i = 0; i < count; i += 1) {
        const start = mix(from, to, i / count);
        const end = mix(from, to, (i + 1) / count);
        const top = add(start, thick);
        const lip = add(end, thin);
        pen.draw([top, lip], 'edge');
        pen.draw([start, top], 'detail');
        pen.draw([lip, add(end, thick)], 'detail');
        drawFace(pen, {
            corners: [start, end, lip, top],
            // A thin one has no room for a dot.
            material: between(height, 0.1, Infinity) ? 'shade' : 'none',
        });
    }
    pen.draw([from, to], 'detail', 0.8);
};

export const drawRing = (
    pen: Pen,
    { center, radius, role }: { center: Point; radius: number; role: Role },
): void => {
    const circle = [...steps(0, 15, 1)].map((i) => {
        const angle = (i / 14) * 2 * Math.PI;
        return add(center, [
            Math.cos(angle) * radius,
            Math.sin(angle) * radius,
            0,
        ]);
    });
    pen.draw(circle, role);
};

export const drawPipe = (
    pen: Pen,
    { points, radius }: { points: readonly Point[]; radius: number },
): void => {
    const left: Point = [-radius, 0, 0];
    const right: Point = [radius, 0, 0];
    for (const side of [left, right]) {
        pen.draw(
            points.map((point) => add(point, side)),
            'detail',
            1.1,
        );
    }
    for (const [from, to] of segments(points)) {
        pen.cover([
            add(from, left),
            add(from, right),
            add(to, right),
            add(to, left),
        ]);
    }
};

// Rows of short dashes, right across, denser and smaller towards the middle.
export const drawGrille = (
    pen: Pen,
    { rows, at }: { rows: readonly Pair[]; at: Point },
): void => {
    rows.forEach(([y, half], row) => {
        for (const side of [-1, 1]) {
            let x = 0.008 + (row % 2) * 0.014;
            while (between(x, 0, half - 0.02)) {
                const length = 0.012 + 0.06 * x;
                // Curved like the bumper it is on.
                const z = 0.12 * x * x;
                pen.line(
                    add(at, [side * x, y, z]),
                    add(at, [side * Math.min(half, x + length), y, z]),
                    [1.1, 0.85, 0.85],
                );
                x += length + 0.016 + 0.024 * x;
            }
        }
    });
};
