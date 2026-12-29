import { segments } from '../../projection/vector';
import type { Pose } from './poses';

export type Circle = readonly [x: number, y: number, radius: number];

// Two circles and what is between them: all the squirrel is made of.
export interface Limb {
    from: Circle;
    to: Circle;
    fur: 'coat' | 'belly';
}

// Between two nodes of the tail, for a smooth curve.
const BENDS = 4;

const curve = (a: number, b: number, c: number, d: number, t: number): number =>
    0.5 *
    (2 * b +
        (c - a) * t +
        (2 * a - 5 * b + 4 * c - d) * t ** 2 +
        (3 * b - a - 3 * c + d) * t ** 3);

// Through every node (Catmull-Rom).
const smooth = (nodes: readonly Circle[]): Circle[] =>
    segments(nodes).flatMap(([from, to], i) => {
        const before = nodes[i - 1] ?? from;
        const after = nodes[i + 2] ?? to;
        const along = (t: number): Circle => [
            curve(before[0], from[0], to[0], after[0], t),
            curve(before[1], from[1], to[1], after[1], t),
            curve(before[2], from[2], to[2], after[2], t),
        ];
        const bends = Array.from({ length: BENDS }, (_, k) =>
            along((k + 1) / BENDS),
        );
        return i === 0 ? [from, ...bends] : bends;
    });

const between = (a: Circle, b: Circle, t: number, radius: number): Circle => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    radius,
];

// From the farthest to the nearest. `turn` goes from 1, its head ahead, to -1, looking back.
export const limbsOf = (pose: Pose, turn = 1): Limb[] => {
    const p = pose as unknown as Record<keyof Pose, Circle>;
    const [headX] = p.head;
    const turned = ([x, y, radius]: Circle): Circle => [
        headX + (x - headX) * turn,
        y,
        radius,
    ];
    const coat = (from: Circle, to: Circle): Limb => ({
        from,
        to,
        fur: 'coat',
    });
    const knee: Circle = [
        p.hip[0] + (p.foot[0] - p.hip[0]) * 0.35 + 0.04,
        p.hip[1] * 0.75 + p.foot[1] * 0.25,
        p.hip[2] * 0.62,
    ];
    const heel: Circle = between(p.foot, knee, 0.35, 0.05);
    const skull: Circle = [p.head[0], p.head[1] + p.head[2] * 0.5, 0.07];
    const farEar: Circle = [p.ear[0] + 0.12, p.ear[1] - 0.01, p.ear[2]];
    return [
        ...segments(smooth([p.tail1, p.tail2, p.tail3, p.tail4, p.tail5])).map(
            ([from, to]) => coat(from, to),
        ),
        coat(p.hip, p.chest),
        coat(p.chest, p.head),
        coat(turned(skull), turned(p.ear)),
        coat(turned(skull), turned(farEar)),
        coat(p.head, turned(p.nose)),
        coat(p.hip, knee),
        coat(knee, heel),
        coat(heel, p.foot),
        {
            from: between(p.hip, p.chest, 0.75, p.chest[2] * 0.55),
            to: between(p.chest, p.head, 0.35, p.chest[2] * 0.5),
            fur: 'belly',
        },
        coat(between(p.chest, p.head, -0.1, 0.055), p.paw),
    ];
};

export const eyeOf = (pose: Pose, turn = 1): readonly [number, number] => {
    const { head, nose } = pose as unknown as Record<keyof Pose, Circle>;
    return [
        head[0] + (nose[0] - head[0]) * 0.38 * turn,
        head[1] + head[2] * 0.28,
    ];
};
