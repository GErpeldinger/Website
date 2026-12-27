import { chance } from '../dice';
import type { Pen } from '../pen';
import type { Clump, Hedge, Pair, Tree } from '../scene';
import { add, between, lerp, mix, scale, unit, type Point } from '../vector';

// How a branch grows, and how bright it is.
interface Growth {
    bend: number;
    lift: number;
    // The odds of a side branch at each joint, and how wide it opens.
    fork: number;
    open: number;
    // How many times it divides. The last two levels are too thin for a line: loose dots.
    levels: number;
    light: number;
}

const JOINTS = 3;

const branch = (
    pen: Pen,
    from: Point,
    towards: Point,
    length: number,
    level: number,
    growth: Growth,
): void => {
    const { bend, lift, fork, open, levels, light } = growth;
    const { roll } = pen;
    const bright = light * (1 - level * 0.17);
    let at = from;
    let way = towards;
    for (let i = 0; i < JOINTS; i += 1) {
        way = unit(
            add(way, [(roll() - 0.5) * bend, lift, (roll() - 0.5) * bend]),
        );
        const next = add(at, scale(way, length / JOINTS));
        if (level >= levels - 1) {
            for (let j = 0; j < 4; j += 1) {
                pen.dot(
                    mix(at, next, roll()),
                    1.05 + 0.5 * roll(),
                    bright * (1.1 + 0.9 * roll()),
                    0.5,
                );
            }
        } else {
            pen.line(at, next, [
                1.9 - level * 0.42,
                bright * 0.56,
                0.5 - level * 0.06,
            ]);
        }
        at = next;
        if (level < levels && chance(roll, fork)) {
            const angle = roll() * 2 * Math.PI;
            const out = open * (0.6 + 0.8 * roll());
            branch(
                pen,
                at,
                add(way, [Math.cos(angle) * out, 0, Math.sin(angle) * out]),
                length * (0.55 + 0.25 * roll()),
                level + 1,
                growth,
            );
        }
    }
    if (level < levels) {
        for (const side of [-1, 1]) {
            branch(
                pen,
                at,
                add(way, [
                    side * open * (0.5 + 0.5 * roll()),
                    0,
                    (roll() - 0.5) * open,
                ]),
                length * 0.66,
                level + 1,
                growth,
            );
        }
    }
};

// Further rows of a wood are dimmer.
const dimming = (z: number): number => (z < 30 ? 1.1 : z < 36 ? 0.8 : 0.6);

// A ragged cone: tiers of drooping boughs with upturned tips, fading into the undergrowth. Its top
// is drawn, the rest is loose dots, thicker towards the tips.
export const drawPine = (
    pen: Pen,
    [x, z, height]: Tree,
    light: number,
): void => {
    const { roll, density } = pen;
    const tiers = Math.round(height * 1.5 * (density < 1 ? 0.75 : 1));
    const spread = height * (0.17 + 0.07 * roll());
    const dots = Math.round(20 * Math.max(0.5, density));
    for (const side of [-1, 1]) {
        let last: Point = [x, height, z];
        for (let i = 1; i <= tiers; i += 1) {
            const t = (i - 0.5 * roll()) / tiers;
            const y = height * (1 - 0.84 * t);
            const reach = spread * t ** 0.72 * (0.6 + 0.75 * roll()) + 0.05;
            const bright = light * dimming(z) * (1 - t) ** 0.55 * 1.35;
            const tip: Point = [x + side * reach, y - reach * 0.1, z];
            const bend: Point = [x + side * reach * 0.55, y - reach * 0.16, z];
            const notch: Point = [
                x + side * reach * (0.25 + 0.15 * roll()),
                y - reach * 0.3,
                z,
            ];
            if (between(t, 0, 0.3)) {
                pen.line(last, bend, [0.8, bright * 0.8, 0.36]);
                pen.line(bend, tip, [0.8, bright * 0.8, 0.4]);
            }
            for (let j = 0; j < dots; j += 1) {
                const u = Math.sqrt(roll());
                const [dotX, dotY] = mix(
                    chance(roll, 0.5) ? last : notch,
                    between(u, 0.5, 1) ? tip : bend,
                    u,
                );
                pen.dot(
                    [dotX, dotY - 0.14 * roll() * reach, z + roll() - 0.5],
                    1.3,
                    bright * 1.5 * (0.4 + 0.9 * roll()) * (0.5 + 0.7 * u),
                    0.24 + 0.2 * u,
                );
            }
            last = notch;
        }
    }
};

// A tall spindle around a mast.
export const drawPoplar = (
    pen: Pen,
    [x, z, height]: Tree,
    light: number,
): void => {
    pen.line(
        [x, height * 0.3, z],
        [x, height * 0.96, z],
        [1.2, light * 0.8, 0.45],
    );
    for (let i = 0; i < 30; i += 1) {
        const t = 0.2 + 0.75 * (i / 30);
        const side = i % 2 ? 1 : -1;
        branch(
            pen,
            [x, height * t, z],
            [side * (0.2 + 0.15 * pen.roll()), 1, 0],
            height * 0.2 * (1.15 - t),
            2,
            { bend: 0.16, lift: 0.12, fork: 0.3, open: 0.22, levels: 3, light },
        );
    }
};

// A tree in winter: a fan of branches from the top of a trunk that the undergrowth hides.
export const drawBare = (
    pen: Pen,
    [x, z, height]: Tree,
    light: number,
): void => {
    for (let i = -2; i <= 2; i += 1) {
        branch(pen, [x, height * 0.3, z], [i * 0.32, 1, 0], height * 0.34, 1, {
            bend: 0.3,
            lift: 0.1,
            fork: 0.35,
            open: 0.4,
            levels: 3,
            light,
        });
    }
};

const RINGS = 14;

const stem = (
    pen: Pen,
    [x, z]: Pair,
    [top, height]: Pair,
    index: number,
    { light, color, leaf }: { light: number; color: string; leaf: string },
): void => {
    const { roll, density } = pen;
    const at = (i: number): Point => {
        const t = i / RINGS;
        const wave = Math.sin(i * 1.7 + index * 2) * 0.12;
        return [
            lerp(x + (index - 1) * 0.25, top, t ** 1.25) + wave,
            lerp(pen.floor, height, t),
            z + index * 0.3,
        ];
    };
    const leaves = Math.round(80 * density);
    for (let i = 0; i < RINGS; i += 1) {
        const t = i / RINGS;
        const from = at(i);
        const to = at(i + 1);
        const radius = 0.24 * (1 - t * 0.75);
        pen.dip(color);
        for (const side of [-1, 1]) {
            pen.line(
                add(from, [side * radius, 0, 0]),
                add(to, [side * radius * 0.93, 0, 0]),
                [1.3, light * 0.9, 0.55],
            );
        }
        // Branches from the sixth ring up, on one side then the other, now and then on both.
        const sides = i % 3 ? [i % 2 ? 1 : -1] : [-1, 1];
        for (const side of i > 5 ? sides : []) {
            branch(
                pen,
                mix(from, to, roll()),
                [side * (0.45 + 0.5 * roll()), 0.8, 0],
                height * 0.2 * (1.3 - t * 0.75),
                1,
                {
                    bend: 0.55,
                    lift: 0.2,
                    fork: 0.34,
                    open: 0.42,
                    levels: density < 1 ? 2 : 3,
                    light,
                },
            );
        }
        // A sleeve of leaves up to two thirds of the stem.
        pen.dip(leaf);
        for (let k = 0; i < 9 && k < leaves; k += 1) {
            const angle = roll() * 2 * Math.PI;
            const out = (radius + 0.12 + 0.26 * roll()) * (1 - t * 0.35);
            pen.dot(
                add(mix(from, to, roll()), [
                    Math.cos(angle) * out,
                    (roll() - 0.5) * 0.4,
                    Math.sin(angle) * out,
                ]),
                1.5,
                light * 1.35 * (0.25 + 0.6 * roll()),
                0.35 + 0.2 * roll(),
            );
        }
    }
};

export const drawIvy = (
    pen: Pen,
    { foot, stems }: Clump,
    look: { light: number; color: string; leaf: string },
): void => {
    stems.forEach((top, i) => {
        stem(pen, foot, top, i, look);
    });
};

// A bank of loose dots, brighter towards its uneven top.
export const drawHedge = (
    pen: Pen,
    { from: [x0, z0], to: [x1, z1], height, light }: Hedge,
): void => {
    const { roll, floor } = pen;
    const top = height * 0.82;
    pen.cover([
        [x0, floor, z0],
        [x1, floor, z1],
        [x1, top, z1],
        [x0, top, z0],
    ]);
    const count = Math.round(2400 * pen.density);
    for (let i = 0; i < count; i += 1) {
        const u = roll();
        const v = Math.sqrt(roll());
        const crest =
            height * (0.86 + 0.14 * Math.sin(u * 40) * Math.sin(u * 13));
        pen.dot(
            [
                lerp(x0, x1, u),
                lerp(floor, crest, v),
                lerp(z0, z1, u) - 0.05 - roll() * 0.5,
            ],
            1.1,
            light * (0.25 + 0.65 * v * roll()),
            0.35,
        );
    }
};
