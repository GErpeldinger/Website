import { describe, expect, it } from 'vitest';
import {
    chainsTo,
    type Chain,
    type Edge,
    type Pipe,
} from '../../../../assets/game/projection/chains';
import type { SceneObject } from '../../../../assets/game/projection/scene';
import type { Deep } from '../../../../assets/game/projection/sight';
import { thing } from './deep_scene';

type Triple = [number, number, number];
const deep = ([x, y, z]: Triple): Deep => ({ x, y, z });

// A metre is 100 px, and the floor at 700.
const REACH = {
    wide: 40,
    hop: 140,
    leap: { up: 140, across: 140, reach: 79 },
};
const BARN = thing('barn');
const CART = thing('cart');
const PORCH = thing('porch');

const edge = (
    object: SceneObject,
    line: Triple[],
    over: Partial<Edge> = {},
): Edge => ({
    object,
    name: `${object.name} 1`,
    line: line.map(deep),
    isHouse: object === BARN,
    isAcross: true,
    ...over,
});
const roof = (y = 500, left = 600, right = 900, z = 500): Edge =>
    edge(BARN, [
        [left, y, z],
        [right, y, z],
    ]);
const pipe = (x = 620, top = 530, z = 480): Pipe => ({
    object: BARN,
    name: 'barn 1',
    points: [
        [x, 700, z],
        [x, top, z],
    ].map((at) => deep(at as Triple)),
});
// The cart is 50 px behind where its floor starts.
const cart = (y = 610, z = 400, left = 700, right = 800): Edge =>
    edge(CART, [
        [left, y, z],
        [right, y, z],
    ]);

const chains = (
    edges: Edge[],
    pipes: Pipe[] = [],
    { reach = REACH, nearest = 350 } = {},
): Chain[] =>
    chainsTo(edges, pipes, reach, {
        metre: 100,
        floor: 700,
        nearest: () => nearest,
    });

const kinds = (all: Chain[]): string[] =>
    all.map(
        ({ by, links }) => `${by}: ${links.map(({ kind }) => kind).join(' ')}`,
    );
const lastTo = ([chain]: Chain[]): Deep | undefined => chain?.links.at(-1)?.to;

describe('up a pipe', () => {
    it('is onto the edge whose end is by its top', () => {
        const [chain, ...others] = chains([roof()], [pipe()]);
        expect(others).toEqual([]);
        expect(chain).toEqual({
            line: roof().line,
            onto: 'barn 1',
            by: 'barn 1',
            foot: deep([620, 700, 480]),
            links: [
                {
                    kind: 'pipe',
                    pipe: pipe().points,
                    line: roof().line,
                    to: deep([624, 500, 500]),
                },
            ],
            seen: [{ object: [BARN], points: pipe().points }],
            long: 480 + 170,
        });
    });

    it('is so by the right end too', () => {
        expect(lastTo(chains([roof()], [pipe(890)]))).toEqual(
            deep([876, 500, 500]),
        );
    });

    it('is onto the nearest point of a roof that rises', () => {
        const slope = edge(BARN, [
            [600, 500, 500],
            [900, 350, 500],
        ]);
        const { x, y } = lastTo(chains([slope], [pipe(655, 510, 480)])) ?? {};
        expect(x).toBeCloseTo(640);
        expect(y).toBeCloseTo(480);
    });

    it('is none to a roof from another: he only steps to the next', () => {
        const above = roof(400, 600, 900, 600);
        expect(chains([roof(), above], [pipe()])).toHaveLength(1);
    });

    it('is none when no end is by its top, or it is another’s', () => {
        expect(chains([roof()], [pipe(600, 560, 500)])).toHaveLength(1);
        expect(chains([roof()], [pipe(600, 561, 500)])).toEqual([]);
        expect(
            chains([roof()], [{ ...pipe(), object: thing('mill') }]),
        ).toEqual([]);
    });

    it('goes on along an edge that goes away, to the next', () => {
        const away = edge(
            BARN,
            [
                [900, 500, 500],
                [900, 500, 700],
            ],
            { isAcross: false },
        );
        const far = roof(495, 880, 1200, 720);
        const all = chains([away, far], [pipe(890, 520, 480)]);
        expect(kinds(all)).toEqual(['barn 1: pipe walk']);
        const [chain] = all;
        expect(chain?.line).toBe(far.line);
        // Along the edge, to its corner, then a step onto the next.
        expect(chain?.links[1]).toEqual({
            kind: 'walk',
            line: [
                deep([900, 500, 500]),
                deep([900, 500, 700]),
                deep([904, 495, 720]),
            ],
            to: deep([904, 495, 720]),
        });
        expect(chain?.seen).toHaveLength(2);
        expect(chain?.long).toBeCloseTo(480 + 180 + 200 + Math.hypot(4, 5, 20));
    });

    it('follows the bends of an edge, whichever way he goes', () => {
        const bent = (points: Triple[]): Edge => edge(BARN, points);
        const ridge = bent([
            [600, 500, 500],
            [700, 460, 500],
            [800, 440, 500],
            [900, 500, 500],
        ]);
        const next = roof(500, 910, 1200);
        const right = chains([ridge, next], [pipe()]).at(-1);
        const walk = right?.links[1];
        expect(walk?.kind === 'walk' && walk.line.map(({ x }) => x)).toEqual([
            624, 700, 800, 900, 934,
        ]);
        const before = roof(500, 300, 590);
        const left = chains([ridge, before], [pipe(890)]).at(-1);
        const back = left?.links[1];
        expect(back?.kind === 'walk' && back.line.map(({ x }) => x)).toEqual([
            876, 800, 700, 600, 566,
        ]);
    });

    it('is no way on to an edge that is more than a step away', () => {
        const near = roof(500, 940, 1200);
        expect(chains([roof(), near], [pipe()])).toHaveLength(2);
        const far = roof(500, 941, 1200);
        expect(chains([roof(), far], [pipe()])).toHaveLength(1);
    });
});

describe('from the floor', () => {
    it('is a hop onto what is low, then a leap to a roof, by its nearer end', () => {
        const all = chains([cart(), roof(500, 620)]);
        expect(kinds(all)).toEqual(['cart: hop walk leap']);
        const [chain] = all;
        expect(chain?.foot).toEqual(deep([750, 700, 330]));
        const from = deep([720, 610, 400]);
        expect(chain?.links).toEqual([
            { kind: 'hop', to: deep([750, 610, 400]), on: 'cart' },
            { kind: 'walk', line: [deep([750, 610, 400]), from], to: from },
            {
                kind: 'leap',
                line: roof(500, 620).line,
                to: deep([720, 500, 500]),
                on: 'barn',
            },
        ]);
        expect(chain?.seen.map(({ object }) => object)).toEqual([
            [CART],
            [CART, BARN],
        ]);
        expect(chain?.long).toBe(623);
    });

    it('goes to the right end when that is the nearer one', () => {
        const all = chains([cart(), roof(500, 500, 810)]);
        expect(lastTo(all)).toEqual(deep([780, 500, 500]));
        // As far from both, it is that one too.
        expect(lastTo(chains([cart(), roof()]))).toEqual(deep([780, 500, 500]));
    });

    it('leaps from where he landed when that is the place', () => {
        const to = (right: number): string[] =>
            kinds(chains([cart(610, 400, 700, right), roof()]));
        expect(to(740)).toEqual(['cart: hop leap']);
        expect(to(742)).toEqual(['cart: hop leap']);
        expect(to(744)).toEqual(['cart: hop walk leap']);
    });

    it.each([
        ['a metre up', cart(600), 350, 1],
        ['higher', cart(599), 350, 0],
        ['no higher than the floor', cart(699), 350, 0],
        ['two metres in', cart(610, 530), 350, 1],
        ['further in', cart(610, 531), 350, 0],
        ['at the road', cart(610, 100), 20, 0],
        ['just behind it', cart(610, 100), 21, 1],
    ])('hops onto what is %s, or not', (_where, first, nearest, many) => {
        const over = roof(480, 600, 900, (first.line[0]?.z ?? 0) + 80);
        const all = chainsTo([first, over], [], REACH, {
            metre: 100,
            floor: 700,
            nearest: () => nearest,
        });
        expect(all).toHaveLength(many);
    });

    it('hops no higher than he can on this page', () => {
        const reach = { ...REACH, hop: 89 };
        expect(chains([cart(), roof()], [], { reach })).toEqual([]);
    });

    it.each([
        ['as high as he can', roof(391), 1],
        ['higher', roof(390), 0],
        ['as far in as he can', roof(500, 600, 900, 560), 1],
        ['further in', roof(500, 600, 900, 561), 0],
        ['as far aside as he can', roof(500, 896, 1200), 1],
        ['further aside', roof(500, 897, 1200), 0],
        ['no higher than his soles', roof(610, 600, 900, 520), 0],
    ])('leaps to a roof that is %s, or not', (_where, to, many) => {
        expect(chains([cart(), to])).toHaveLength(many);
    });

    it('steps onto a roof that is right there', () => {
        expect(kinds(chains([cart(), roof(550, 600, 900, 480)]))).toEqual([
            'cart: hop walk hop',
        ]);
        expect(kinds(chains([cart(), roof(550, 600, 900, 481)]))).toEqual([
            'cart: hop walk leap',
        ]);
    });

    it('goes up as high as he can by hops, from a part to the next', () => {
        const seat = cart(560, 420, 760, 860);
        const all = chains([cart(), seat, roof(500, 600, 900, 510)]);
        // The high one alone is 140 px over the floor.
        expect(kinds(all)).toEqual(['cart: hop walk hop walk leap']);
    });

    it('names what he goes by, each thing once', () => {
        const porch = edge(PORCH, [
            [820, 540, 450],
            [900, 540, 450],
        ]);
        const all = chains([cart(), porch, roof()]);
        expect(kinds(all)).toContain('cart porch: hop walk hop walk hop');
    });

    it('is as many as the things he can go by', () => {
        const porch = edge(PORCH, [
            [820, 490, 450],
            [900, 490, 450],
        ]);
        expect(kinds(chains([cart(), porch, roof(440)]))).toEqual([
            'cart: hop walk leap',
            'cart porch: hop walk leap walk hop',
        ]);
    });

    it('is none onto what is no roof, nor onto an edge that goes away', () => {
        expect(chains([cart()])).toEqual([]);
        const away = edge(
            BARN,
            [
                [750, 500, 450],
                [750, 500, 600],
            ],
            { isAcross: false },
        );
        expect(chains([cart(), away])).toEqual([]);
        expect(chains([])).toEqual([]);
    });
});
