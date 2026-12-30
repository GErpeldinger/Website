import { tint } from '../squirrel/pencil';
import type { Swallow } from './birds';
import data from './line.json';

export interface Plumage {
    body: string;
    back: string;
    throat: string;
}

type Spot = readonly [x: number, y: number];
// Where it starts, then a bend and an end for each side of it.
type Shape = readonly [Spot, ...(readonly [bend: Spot, end: Spot])[]];

// In lengths of its body, y going down. On the wire its feet are at 0; in the air, its chest is.
const PERCHED: Record<keyof Plumage, Shape> = {
    body: [
        [-0.16, 0.05],
        [
            [-0.2, -0.45],
            [0.02, -0.78],
        ],
        [
            [0.12, -0.95],
            [0.25, -0.8],
        ],
        [
            [0.3, -0.77],
            [0.42, -0.72],
        ],
        [
            [0.3, -0.68],
            [0.27, -0.6],
        ],
        [
            [0.3, -0.2],
            [0.02, 0.02],
        ],
        // The two streamers of its tail, under the wire.
        [
            [-0.06, 0.3],
            [-0.08, 0.66],
        ],
        [
            [-0.13, 0.4],
            [-0.15, 0.3],
        ],
        [
            [-0.2, 0.42],
            [-0.27, 0.6],
        ],
        [
            [-0.22, 0.3],
            [-0.16, 0.05],
        ],
    ],
    back: [
        [0, -0.62],
        [
            [-0.22, -0.4],
            [-0.3, 0.22],
        ],
        [
            [0, 0],
            [0.06, -0.42],
        ],
        [
            [0.06, -0.56],
            [0, -0.62],
        ],
    ],
    throat: [
        [0.2, -0.7],
        [
            [0.34, -0.66],
            [0.27, -0.52],
        ],
        [
            [0.14, -0.54],
            [0.2, -0.7],
        ],
    ],
};
const FLYING: Pick<Record<keyof Plumage, Shape>, 'body' | 'throat'> = {
    body: [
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
            [-0.78, -0.12],
        ],
        [
            [-0.56, 0],
            [-0.44, 0.01],
        ],
        [
            [-0.56, 0.04],
            [-0.76, 0.1],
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
    ],
    throat: [
        [0.4, 0],
        [
            [0.36, 0.12],
            [0.22, 0.12],
        ],
        [
            [0.26, 0],
            [0.4, 0],
        ],
    ],
};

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

// A swallow in the light of the hologram: the pale body, a dark back or wings, and a russet throat.
export const drawSwallow = (
    pen: CanvasRenderingContext2D,
    { x, y, metre, facing, wings }: Swallow,
    { body, back, throat }: Plumage,
    light: number,
): void => {
    const size = metre * data.bird.long;
    const ahead = facing === 1 ? size : -size;
    const fill = (shape: Shape, ink: string): void => {
        const at = ([across, down]: Spot): [number, number] => [
            x + across * ahead,
            y + down * size,
        ];
        const [start, ...sides] = shape;
        const path = new Path2D();
        path.moveTo(...at(start));
        for (const [bend, end] of sides) {
            path.quadraticCurveTo(...at(bend), ...at(end));
        }
        pen.fillStyle = ink;
        pen.fill(path);
    };
    pen.globalAlpha = light;
    const [pale, dark, warm] = [
        tint(body, 0.9),
        tint(back, 0.7),
        tint(throat, 0.7),
    ];
    if (wings === undefined) {
        fill(PERCHED.body, pale);
        fill(PERCHED.back, dark);
        fill(PERCHED.throat, warm);
    } else {
        fill(wing(wings, 0.85), dark);
        fill(FLYING.body, pale);
        fill(FLYING.throat, warm);
        fill(wing(wings, 1), dark);
    }
    pen.globalAlpha = 1;
};
