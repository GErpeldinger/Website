import type { Pen, Role } from '../pen';
import type { Pole, Wire } from '../scene';
import { add, mix, type Point } from '../vector';
import { drawPipe } from './parts';

const PARTS = 26;

// The point of a hanging wire at a part of its way, from 0 to 1.
export const alongWire = ({ from, to, sag }: Wire, part: number): Point =>
    add(mix(from, to, part), [0, -4 * sag * part * (1 - part), 0]);

export const drawWire = (pen: Pen, wire: Wire & { role: Role }): void => {
    const points = Array.from({ length: PARTS + 1 }, (_, i) =>
        alongWire(wire, i / PARTS),
    );
    pen.draw(points, wire.role);
};

export const drawPole = (pen: Pen, { foot, height, radius }: Pole): void => {
    drawPipe(pen, { points: [foot, add(foot, [0, height, 0])], radius });
};
