import {
    LAYOUT,
    Pen,
    type Picture,
} from '../../../../assets/game/projection/pen';
import type { Camera, Color } from '../../../../assets/game/projection/scene';
import type { View } from '../../../../assets/game/projection/view';
import type { Point } from '../../../../assets/game/projection/vector';

// What the tests of the shapes share: a pen, and ways to read what it drew.

const colors: Record<string, Color> = {
    blue: { light: '#0000ff', strength: 0 },
    red: { light: '#ff0000', strength: 1 },
    leaf: { light: '#00ff00', strength: 0.5, plant: true },
};

export const penOf = (density = 1): Pen => {
    const pen = new Pen([2, 1, -10], -0.5, density, colors);
    pen.start('test', 0);
    pen.dip('blue');
    return pen;
};

const rows = (data: Float32Array, layout: readonly number[]): number[][] => {
    const size = layout.reduce((sum, part) => sum + part, 0);
    return Array.from({ length: data.length / size }, (_, i) => [
        ...data.slice(i * size, (i + 1) * size),
    ]);
};

export interface Mark {
    at: Point;
    size: number;
    bright: number;
    heat: number;
    ink: [light: number, strength: number];
}

export const dotsOf = ({ dots }: Picture): Mark[] =>
    rows(dots, LAYOUT.dots).map(
        ([
            x = 0,
            y = 0,
            z = 0,
            size = 0,
            bright = 0,
            heat = 0,
            ,
            ink = 0,
            strength = 0,
        ]) => ({
            at: [x, y, z],
            size,
            bright,
            heat,
            ink: [ink, strength],
        }),
    );

export const linesOf = ({
    lines,
}: Picture): (Omit<Mark, 'at'> & { from: Point; to: Point })[] =>
    rows(lines, LAYOUT.lines).map(
        ([
            x = 0,
            y = 0,
            z = 0,
            x1 = 0,
            y1 = 0,
            z1 = 0,
            size = 0,
            bright = 0,
            heat = 0,
            ,
            ink = 0,
            strength = 0,
        ]) => ({
            from: [x, y, z],
            to: [x1, y1, z1],
            size,
            bright,
            heat,
            ink: [ink, strength],
        }),
    );

export const hullOf = ({
    hull,
}: Picture): { at: Point; glow: number; ink: number[] }[] =>
    rows(hull, LAYOUT.hull).map(([x = 0, y = 0, z = 0, glow = 0, ...ink]) => ({
        at: [x, y, z],
        glow,
        ink,
    }));

// A print of the whole picture: how many of each, and a sum that any change to one number moves.
// The pictures were settled by eye: a print that changes means looking at the page again.
export const printOf = (picture: Picture): string => {
    let sum = 0;
    for (const data of [picture.dots, picture.lines, picture.hull]) {
        for (const value of data) {
            sum = (Math.imul(sum, 31) + Math.round(value * 1000)) | 0;
        }
    }
    const counts = [
        dotsOf(picture).length,
        linesOf(picture).length,
        hullOf(picture).length / 3,
    ];
    return `${counts.join(' ')} ${(sum >>> 0).toString(16)}`;
};

// Where a point of the scene lands on the page: what the shaders compute.
export const landing = (
    [x, y, z]: Point,
    { eye, yaw }: Camera,
    { center, horizon, focal }: View,
): [x: number, y: number] => {
    const [dx, dy, dz] = [x - eye[0], y - eye[1], z - eye[2]];
    const depth = Math.sin(yaw) * dx + Math.cos(yaw) * dz;
    const aside = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
    return [center + (focal * aside) / depth, horizon - (focal * dy) / depth];
};
