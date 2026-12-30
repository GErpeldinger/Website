import { lerp } from '../../projection/vector';
import { tint } from '../squirrel/pencil';
import data from './line.json';
import type { Look } from './looks';
import type { Pose } from './pose';

// A swallow as it is drawn: where it is on the page, how long a metre is there, and which way it looks.
export interface Swallow {
    x: number;
    y: number;
    metre: number;
    // How much of its tail shows under its feet, all of it without.
    hangs?: number;
    facing: 1 | -1;
    // It is in the air, on its belly. Upright without, on what it sits on.
    flies: boolean;
    look: Look;
    pose: Pose;
}

export interface Plumage {
    body: string;
    back: string;
    throat: string;
}

type Spot = readonly [x: number, y: number];
// Where it starts, then a bend and an end for each side of it.
type Shape = readonly [Spot, ...(readonly [bend: Spot, end: Spot])[]];
type Move = (spot: Spot) => Spot;

const moved = ([start, ...sides]: Shape, move: Move): Shape => [
    move(start),
    ...sides.map(([bend, end]) => [move(bend), move(end)] as const),
];

const turn = ([x, y]: Spot, [aroundX, aroundY]: Spot, angle: number): Spot => {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const [across, down] = [x - aroundX, y - aroundY];
    return [
        aroundX + across * cos - down * sin,
        aroundY + across * sin + down * cos,
    ];
};

// In lengths of its body, y going down. On the wire its feet are at 0; in the air, its chest is.
const TORSO: Shape = [
    [-0.16, 0.05],
    [
        [-0.17, -0.44],
        [0, -0.76],
    ],
    [
        [0.12, -0.85],
        [0.27, -0.7],
    ],
    [
        [0.33, -0.2],
        [0.03, 0.03],
    ],
];
// The two streamers of its tail, under the wire.
const tail = (fork: number): Shape => [
    [-0.16, -0.02],
    [
        [-0.23, 0.3],
        [-0.2 - 0.07 * fork, 0.12 + 0.48 * fork],
    ],
    [
        [-0.19, 0.2 + 0.2 * fork],
        [-0.145, 0.27],
    ],
    [
        [-0.12, 0.2 + 0.22 * fork],
        [-0.12 + 0.05 * fork, 0.14 + 0.54 * fork],
    ],
    [
        [-0.04, 0.3],
        [0.02, 0],
    ],
];
// The back of its neck, from its cap down to its wings.
const NAPE: Shape = [
    [0.06, -0.88],
    [
        [-0.12, -0.76],
        [-0.135, -0.42],
    ],
    [
        [0, -0.5],
        [0.09, -0.66],
    ],
    [
        [0.1, -0.8],
        [0.06, -0.88],
    ],
];
const SHOULDER: Spot = [0.02, -0.6];
const FOLDED: Shape = [
    [0.02, -0.68],
    [
        [-0.22, -0.44],
        [-0.3, 0.22],
    ],
    [
        [0, 0],
        [0.07, -0.42],
    ],
    [
        [0.08, -0.6],
        [0.02, -0.68],
    ],
];

// Where its head is, and how large.
const HEAD: Spot = [0.15, -0.8];
const ROUND = 0.15;
// From a point of a circle, to others round it: a bend for each eighth of a turn or less.
const arc = (radius: number, from: number, to: number): Shape => {
    const count = Math.ceil(Math.abs(to - from) / (Math.PI / 4));
    const part = (to - from) / count;
    const spot = (at: number, far: number): Spot => {
        const angle = from + at * part;
        return [far * Math.cos(angle), far * Math.sin(angle)];
    };
    const bend = radius / Math.cos(part / 2);
    return [
        spot(0, radius),
        ...Array.from(
            { length: count },
            (_, i) => [spot(i + 0.5, bend), spot(i + 1, radius)] as const,
        ),
    ];
};
const FACE = arc(ROUND, 0, 2 * Math.PI);
// Seen from its side, or from the front as it turns. From the middle of its head.
const cap = (head: number): Shape => {
    // Down to its eyes and under them from the front.
    const low = 0.12 + 0.3 * (1 - Math.abs(head));
    const tilt = -0.42 * head;
    return arc(ROUND * 1.03, Math.PI - low + tilt, 2 * Math.PI + low + tilt);
};
const eyes = (head: number): Shape[] =>
    [-1, 1].map((side) => {
        const x = 0.07 * head + side * 0.065 * (1 - Math.abs(head));
        return moved(arc(0.024, 0, 2 * Math.PI), ([across, down]) => [
            x + across,
            down - 0.045,
        ]);
    });
const beak = (head: number): Shape => {
    const front = 1 - Math.abs(head);
    return [
        [0.13 * head - 0.04 * front, 0.01 * front - 0.02],
        [
            [0.2 * head, 0],
            [0.29 * head, 0.07 + 0.03 * front],
        ],
        [
            [0.18 * head, 0.07],
            [0.13 * head + 0.04 * front, 0.06 - 0.07 * front],
        ],
    ];
};
const bib = (head: number): Shape => {
    const middle = 0.07 * head;
    return [
        [middle - 0.085, 0.06],
        [
            [middle, 0.02],
            [middle + 0.085, 0.06],
        ],
        [
            [middle + 0.1, 0.2],
            [middle + 0.02 * head, 0.3],
        ],
        [
            [middle - 0.1, 0.2],
            [middle - 0.085, 0.06],
        ],
    ];
};

// Where its feathers stand on end: from there, that way. On its head, from the middle of it, and on its body.
type Tuft = readonly [from: Spot, way: Spot, ink: 'back' | 'body'];
const CREST: readonly Tuft[] = [
    [[-0.1, -0.1], [-0.5, -1], 'back'],
    [[-0.02, -0.14], [0, -1.2], 'back'],
    [[0.06, -0.12], [0.5, -1], 'back'],
];
const RUFF: readonly Tuft[] = [
    [[-0.08, -0.62], [-1, -0.5], 'back'],
    [[-0.13, -0.4], [-1.1, -0.1], 'back'],
    [[0.27, -0.6], [1, -0.2], 'body'],
    [[0.27, -0.42], [1.1, 0.2], 'body'],
    [[0.22, -0.22], [0.9, 0.6], 'body'],
];
const tuft = ([x, y]: Spot, [across, down]: Spot, long: number): Shape => {
    const [wideX, wideY] = [-down * 0.05, across * 0.05];
    const tip: Spot = [x + across * long, y + down * long];
    return [
        [x - wideX, y - wideY],
        [tip, tip],
        [
            [x + wideX, y + wideY],
            [x + wideX, y + wideY],
        ],
    ];
};

const flying = (fork: number): Shape => [
    [0.5, -0.02],
    [
        [0.36, -0.18],
        [0.16, -0.14],
    ],
    [
        [-0.1, -0.12],
        [-0.3, -0.03],
    ],
    [
        [-0.5, -0.08],
        [-0.42 - 0.36 * fork, -0.12],
    ],
    [
        [-0.56, 0],
        [-0.44, 0.01],
    ],
    [
        [-0.56, 0.04],
        [-0.42 - 0.34 * fork, 0.1],
    ],
    [
        [-0.5, 0.08],
        [-0.3, 0.05],
    ],
    [
        [0.1, 0.2],
        [0.36, 0.08],
    ],
    [
        [0.42, 0.04],
        [0.5, -0.02],
    ],
];
const FLYING_CAP: Shape = [
    [0.44, -0.05],
    [
        [0.36, -0.18],
        [0.16, -0.14],
    ],
    [
        [0.3, -0.07],
        [0.44, -0.05],
    ],
];
const FLYING_BIB: Shape = [
    [0.42, 0.01],
    [
        [0.36, 0.13],
        [0.2, 0.13],
    ],
    [
        [0.26, 0],
        [0.42, 0.01],
    ],
];

// A long sickle, from the chest back to a tip that goes up and down.
const wing = (high: number, long: number): Shape => [
    [0.22, -0.06],
    [
        [0.2 * long, -0.5 * high * long],
        [-0.34 * long, -0.86 * high * long],
    ],
    [
        [-0.1 * long, -0.3 * high * long],
        [-0.12, 0],
    ],
    [
        [0.06, 0.02],
        [0.22, -0.06],
    ],
];

type Part = readonly [ink: keyof Plumage, shape: Shape];

const inTheAir = ({ round, fork }: Look, { wings = 0 }: Pose): Part[] => {
    const wide: Move = ([x, y]) => [x, y * round];
    return [
        ['back', wing(wings, 0.85)],
        ['body', moved(flying(fork), wide)],
        ['back', moved(FLYING_CAP, wide)],
        ['throat', moved(FLYING_BIB, wide)],
        ['back', wing(wings, 1)],
    ];
};

const tufts = (fluff: number, plump: Move, facing: Move): Part[] => [
    ...RUFF.map(([from, way, ink]): Part => [
        ink,
        tuft(plump(from), way, 0.17 * fluff),
    ]),
    ...CREST.map(([from, way, ink]): Part => [
        ink,
        moved(tuft(from, way, 0.17 * fluff), facing),
    ]),
];

const upright = (
    { round, fork }: Look,
    { head, nod, droop, fluff, wings }: Pose,
): Part[] => {
    const wide = round * (1 + 0.24 * fluff);
    // Rounder on each side of the line from its feet to its neck.
    const plump: Move = ([x, y]) => {
        const middle = 0.03 - 0.12 * y;
        return [middle + (x - middle) * wide, y];
    };
    // Its beak goes down on the side it looks to.
    const facing: Move = ([x, y]) => {
        const [across, down] = turn([x, y], [0, 0.05], nod * 1.1 * head);
        return [
            HEAD[0] + across - 0.03 * nod * (1 - head),
            HEAD[1] + down + 0.09 * nod,
        ];
    };
    const hanging: Move = (spot) => turn(spot, SHOULDER, droop * 0.42);
    const short: Move = ([x, y]) => [x, lerp(SHOULDER[1], y, 0.6)];
    const near: Move = ([x, y]) => [x - 0.12, y - 0.52];
    // On the other side of it.
    const far: Move = ([x, y]) => [0.2 - 0.8 * x, y - 0.52];
    const isOpen = wings !== undefined;
    return [
        ...(fluff > 0 ? tufts(fluff, plump, facing) : []),
        ...(isOpen ? [['back', moved(wing(wings, 0.8), far)] as const] : []),
        ['body', tail(fork)],
        ['body', moved(TORSO, plump)],
        ['back', moved(NAPE, plump)],
        ['back', moved(moved(FOLDED, plump), isOpen ? short : hanging)],
        ['throat', moved(bib(head), facing)],
        ['body', moved(FACE, facing)],
        ['back', moved(cap(head), facing)],
        ...eyes(head).map((eye): Part => ['body', moved(eye, facing)]),
        ['back', moved(beak(head), facing)],
        ...(isOpen ? [['back', moved(wing(wings, 1), near)] as const] : []),
    ];
};

// A swallow in the light of the hologram: the pale body, a dark back and cap, and a russet throat.
export const drawSwallow = (
    pen: CanvasRenderingContext2D,
    { x, y, metre, hangs = 1, facing, flies, look, pose }: Swallow,
    plumage: Plumage,
    light: number,
): void => {
    const size = metre * data.bird.long * look.size;
    const sideways = facing * size;
    const { squash, lean, roll, lift, ahead } = pose;
    const inks: Plumage = {
        body: tint(plumage.body, 0.9),
        back: tint(plumage.back, look.back),
        throat: tint(plumage.throat, look.throat),
    };
    const under = flies ? 1 : hangs;
    const at: Move = ([across, high]) => {
        const down = Math.min(high, high * under);
        // What is under the wire stays as it is.
        const low = Math.min(down, 0) * -0.2 * squash;
        const bent = turn(
            [across * (1 + 0.1 * squash), down + low],
            [0, 0],
            down < 0 ? lean : 0,
        );
        const [px, py] = turn(bent, [0, 0], roll);
        return [x + (px + ahead) * sideways, y + (py - lift) * size];
    };
    pen.globalAlpha = light;
    for (const [ink, shape] of flies
        ? inTheAir(look, pose)
        : upright(look, pose)) {
        const [start, ...sides] = moved(shape, at);
        const path = new Path2D();
        path.moveTo(...start);
        for (const [bend, end] of sides) {
            path.quadraticCurveTo(...bend, ...end);
        }
        pen.fillStyle = inks[ink];
        pen.fill(path);
    }
    pen.globalAlpha = 1;
};
