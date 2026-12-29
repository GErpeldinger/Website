import { lerp } from '../../projection/vector';

// How the squirrel holds itself, seen from its side: each part is a point or a circle (x forwards, y up
// from its feet, radius). The unit is its height when it sits up, tail apart.
export const PARTS = [
    'hip',
    'chest',
    'head',
    'nose',
    'ear',
    'foot',
    'paw',
    'tail1',
    'tail2',
    'tail3',
    'tail4',
    'tail5',
] as const;
type Part = (typeof PARTS)[number];
export type Pose = Readonly<Record<Part, readonly number[]>>;

// Up on its haunches, its tail in an S along its back.
const sit: Pose = {
    hip: [-0.02, 0.23, 0.23],
    chest: [0.1, 0.55, 0.18],
    head: [0.2, 0.83, 0.15],
    nose: [0.38, 0.78, 0.06],
    ear: [0.12, 1.1, 0.03],
    foot: [0.3, 0.045, 0.045],
    paw: [0.34, 0.5, 0.04],
    tail1: [-0.2, 0.08, 0.08],
    tail2: [-0.46, 0.22, 0.15],
    tail3: [-0.46, 0.62, 0.19],
    tail4: [-0.4, 1, 0.18],
    tail5: [-0.66, 1.14, 0.08],
};

// The same, with something to eat between its paws.
const nibble: Pose = {
    ...sit,
    head: [0.22, 0.79, 0.15],
    nose: [0.38, 0.7, 0.06],
    ear: [0.13, 1.04, 0.035],
    paw: [0.4, 0.62, 0.045],
};

// A bite: only its head and paws move.
const chew: Pose = {
    ...nibble,
    head: [0.22, 0.77, 0.15],
    nose: [0.39, 0.67, 0.06],
    paw: [0.41, 0.58, 0.045],
};

// The end of its tail jerks up.
const flick: Pose = {
    ...sit,
    tail3: [-0.42, 0.62, 0.19],
    tail4: [-0.26, 1.06, 0.17],
    tail5: [-0.4, 1.34, 0.07],
};

// On all fours, gathered before a bound.
const crouch: Pose = {
    hip: [-0.18, 0.25, 0.21],
    chest: [0.2, 0.24, 0.14],
    head: [0.43, 0.36, 0.13],
    nose: [0.59, 0.31, 0.055],
    ear: [0.34, 0.57, 0.035],
    foot: [0.06, 0.04, 0.045],
    paw: [0.32, 0.03, 0.04],
    tail1: [-0.36, 0.24, 0.08],
    tail2: [-0.6, 0.34, 0.13],
    tail3: [-0.84, 0.5, 0.15],
    tail4: [-1.08, 0.5, 0.13],
    tail5: [-1.28, 0.4, 0.05],
};

// In the air, as long as it can be.
const stretch: Pose = {
    hip: [-0.3, 0.27, 0.18],
    chest: [0.2, 0.36, 0.14],
    head: [0.47, 0.5, 0.13],
    nose: [0.63, 0.46, 0.055],
    ear: [0.35, 0.69, 0.035],
    foot: [-0.62, 0.06, 0.04],
    paw: [0.55, 0.18, 0.04],
    tail1: [-0.45, 0.32, 0.08],
    tail2: [-0.72, 0.4, 0.12],
    tail3: [-0.98, 0.4, 0.14],
    tail4: [-1.24, 0.34, 0.12],
    tail5: [-1.46, 0.32, 0.04],
};

// Down on its paws, its hips still up and its feet on their way past them.
const land: Pose = {
    hip: [-0.16, 0.42, 0.2],
    chest: [0.2, 0.26, 0.14],
    head: [0.45, 0.32, 0.13],
    nose: [0.6, 0.24, 0.055],
    ear: [0.38, 0.54, 0.035],
    foot: [0.12, 0.12, 0.045],
    paw: [0.36, 0.03, 0.04],
    tail1: [-0.34, 0.48, 0.08],
    tail2: [-0.56, 0.64, 0.13],
    tail3: [-0.8, 0.68, 0.15],
    tail4: [-1.04, 0.56, 0.13],
    tail5: [-1.24, 0.42, 0.05],
};

export const poses = {
    sit,
    nibble,
    chew,
    flick,
    crouch,
    stretch,
    land,
} as const;

// Turned by a quarter, head up, as on a trunk.
export const upright = (pose: Pose): Pose =>
    Object.fromEntries(
        PARTS.map((part) => {
            const [x = 0, y = 0, ...rest] = pose[part];
            return [part, [-y, x, ...rest]];
        }),
    ) as unknown as Pose;

export const mixPoses = (from: Pose, to: Pose, t: number): Pose =>
    Object.fromEntries(
        PARTS.map((part) => [
            part,
            from[part].map((value, i) => lerp(value, to[part][i] ?? value, t)),
        ]),
    ) as unknown as Pose;
