import { idOf } from '../../../../assets/game/physics/roof_way';
import type {
    Deep,
    Eye,
    Roof,
    Roofs,
    WayLink,
} from '../../../../assets/game/ports/scenery';

// A picture made up for the tests: the road at 700, seen from 300 px over it. What is 1000 px behind it looks
// half as big.
export const EYE: Eye = { center: 500, horizon: 400, focal: 1000 };

const deep = (x: number, y: number, z: number): Deep => ({ x, y, z });

const DOORS = [
    { from: 100, to: 300 },
    { from: 600, to: 900 },
];

// A roof whose ridge is in its middle, and one that goes on to its right end: by a pipe at its left end.
const RIDGE = [deep(200, 460, 500), deep(400, 400, 500), deep(600, 460, 500)];
export const byPipe: Roof = {
    line: RIDGE,
    onto: 'barn',
    by: 'barn 1',
    from: DOORS,
    turns: [],
    foot: deep(210, 700, 500),
    links: [
        {
            kind: 'pipe',
            pipe: [deep(210, 700, 500), deep(210, 470, 500)],
            line: RIDGE,
            to: deep(224, 452.8, 500),
        },
    ],
};

// A low roof over a cart: a hop onto the cart, a walk along it, a leap to the edge of the roof.
const EDGE = [deep(700, 480, 600), deep(1000, 480, 600)];
const onCart: WayLink = {
    kind: 'hop',
    to: deep(760, 620, 480),
    on: 'cart',
};
export const byCart: Roof = {
    line: EDGE,
    onto: 'shed',
    by: 'cart',
    from: [{ from: 650, to: 850 }],
    turns: [],
    foot: deep(760, 700, 400),
    links: [
        onCart,
        {
            kind: 'walk',
            line: [deep(760, 620, 480), deep(780, 620, 520)],
            to: deep(780, 620, 520),
        },
        {
            kind: 'leap',
            line: EDGE,
            to: deep(790, 480, 600),
            on: 'barn',
        },
    ],
};

// The same cart, and from the roof before on to a last one, by an edge that goes away.
const AWAY = [deep(976, 480, 600), deep(976, 480, 800), deep(984, 470, 820)];
const LAST = [deep(960, 470, 820), deep(1200, 470, 820)];
export const further: Roof = {
    line: LAST,
    onto: 'mill',
    by: 'cart',
    from: [{ from: 650, to: 850 }],
    turns: [],
    foot: byCart.foot,
    links: [
        ...byCart.links,
        {
            kind: 'walk',
            line: [deep(790, 480, 600), deep(976, 480, 600)],
            to: deep(976, 480, 600),
        },
        { kind: 'walk', line: AWAY, to: deep(984, 470, 820) },
    ],
};

export const ROOFS: Roofs = { eye: EYE, all: [byPipe, byCart, further] };

export const [BY_PIPE, BY_CART, FURTHER] = [byPipe, byCart, further].map(
    idOf,
) as [string, string, string];
