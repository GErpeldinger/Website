import type { Pen, Role } from '../pen';
import type { Opening, Rectangle } from '../scene';
import {
    between,
    closed,
    lerp,
    mix,
    steps,
    type Point,
    type Polygon,
} from '../vector';
import { drawFace } from './face';

// How wide the frame of a pane is.
const FRAME = 0.07;

const cornersOf = (
    [left, bottom, right, top]: Rectangle,
    z: number,
): Polygon => [
    [left, bottom, z],
    [right, bottom, z],
    [right, top, z],
    [left, top, z],
];

const outline = (
    pen: Pen,
    rectangle: Rectangle,
    z: number,
    role: Role,
    light?: number,
): void => {
    const corners = cornersOf(rectangle, z);
    pen.draw(closed(corners), role, light);
};

// What the glass leaves of its share of the opening: a post on each side, and the rails between.
const joinery = (
    [left, bottom, right, top]: Rectangle,
    [from, low, to, high]: Rectangle,
): Rectangle[] => [
    [left, bottom, from, top],
    [to, bottom, right, top],
    [from, bottom, to, low],
    [from, high, to, top],
];

// The curtains' pattern: a few palm leaves, faint, cut by the frame.
const leaves = (
    pen: Pen,
    [left, bottom, right, top]: Rectangle,
    z: number,
): void => {
    const { roll } = pen;
    const inside = ([x, y]: Point): boolean =>
        between(x, left, right) && between(y, bottom, top);
    const count = Math.round(
        (right - left) * (top - bottom) * 9 * Math.max(0.5, pen.density),
    );
    for (let i = 0; i < count; i += 1) {
        const length = 0.24 + 0.12 * roll();
        const lean = -0.6 + 1.2 * roll();
        const dx = -Math.sin(lean) * length;
        const dy = Math.cos(lean) * length;
        const x = lerp(left, right, roll());
        const y = lerp(bottom + 0.02, top - length, roll());
        for (const t of steps(0.15, 1, 0.2)) {
            const size = 0.24 * (1.1 - t * 0.7);
            for (const side of [-1, 1]) {
                const from: Point = [x + dx * t, y + dy * t, z];
                const tip: Point = [
                    from[0] + (dx * 0.5 - side * dy) * size,
                    from[1] + (dy * 0.5 + side * dx) * size,
                    z,
                ];
                if (inside(from) && inside(tip)) {
                    pen.line(from, tip, [0.8, 0.17, 4.35]);
                }
            }
        }
    }
};

// Where each bar ends and what it bends towards, as shares of half the window.
const BARS = [
    [1, 0.18, 0.55, 0.02],
    [1, 0.42, 0.6, 0.1],
    [1, 0.7, 0.55, 0.22],
    [1, 0.97, 0.42, 0.42],
    [0.62, 1, 0.26, 0.5],
    [0.3, 1, 0.08, 0.5],
] as const;

// Bars fanning out from the middle of the sill.
const fan = (pen: Pen, frame: Rectangle, z: number): void => {
    const [left, bottom, right, top] = frame;
    const middle = (left + right) / 2;
    const foot = bottom + 0.05;
    const wide = (right - left) / 2 - 0.03;
    const high = top - bottom - 0.1;
    outline(pen, [left + 0.03, foot, right - 0.03, top - 0.05], z, 'detail');
    for (const side of [-1, 1]) {
        const at = (x: number, y: number): Point => [
            middle + side * x * wide,
            foot + y * high,
            z,
        ];
        const start: Point = [middle + side * 0.03, foot, z];
        for (const [endX, endY, bendX, bendY] of BARS) {
            const bend = at(bendX, bendY);
            const end = at(endX, endY);
            const curve = [...steps(0, 6, 1)].map((i) =>
                mix(mix(start, bend, i / 5), mix(bend, end, i / 5), i / 5),
            );
            pen.draw(curve, 'detail', 0.95);
        }
    }
};

export const drawOpening = (
    pen: Pen,
    {
        frame,
        z,
        panes,
        material,
        pane,
        leaf,
        bars,
        color,
    }: Opening & {
        color: string;
    },
): void => {
    const [left, bottom, right, top] = frame;
    // All in one plane, or they would slip apart sideways. It is in front of the wall, which has no
    // hole.
    const glass = z - 0.01;
    const width = (right - left) / panes;
    // The glass of each pane.
    const lights = [...steps(0, panes, 1)].map((i): Rectangle => [
        left + i * width + FRAME,
        bottom + FRAME,
        left + (i + 1) * width - FRAME,
        top - FRAME - 0.03,
    ]);
    outline(pen, frame, z, 'edge', 0.9);
    outline(
        pen,
        [left + 0.02, bottom + 0.02, right - 0.02, top - 0.04],
        glass,
        'detail',
    );
    for (const light of lights) {
        const [from, , to] = light;
        const cell: Rectangle = [from - FRAME, bottom, to + FRAME, top];
        for (const part of joinery(cell, light)) {
            const corners = cornersOf(part, glass);
            drawFace(pen, { corners, material: 'frame' });
        }
    }
    pen.dip(pane);
    for (const light of lights) {
        drawFace(pen, { corners: cornersOf(light, glass), material });
    }
    pen.dip(color);
    for (const light of lights) {
        outline(pen, light, glass, 'detail', 0.9);
    }
    for (const [y, role] of [
        [bottom - 0.02, 'edge'],
        [bottom - 0.09, 'fine'],
    ] as const) {
        pen.draw(
            [
                [left - 0.1, y, z - 0.06],
                [right + 0.1, y, z - 0.06],
            ],
            role,
        );
    }
    if (leaf) {
        pen.dip(leaf);
        for (const light of lights) {
            leaves(pen, light, glass);
        }
    }
    if (bars) {
        pen.dip(bars);
        fan(pen, frame, z - 0.03);
    }
};
