import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
    PLAIN,
    type Look,
} from '../../../../../assets/game/hologram/line/looks';
import {
    AT_EASE,
    type Pose,
} from '../../../../../assets/game/hologram/line/pose';
import { drawSwallow } from '../../../../../assets/game/hologram/line/swallow';
import { tint } from '../../../../../assets/game/hologram/squirrel/pencil';
import { fakePaths, FakePen, type Drawn } from '../squirrel/fake_pen';

const PLUMAGE = { body: '#ffffff', back: '#334466', throat: '#cc3311' };
const [pale, dark, warm] = [
    tint(PLUMAGE.body, 0.9),
    tint(PLUMAGE.back, 0.55),
    tint(PLUMAGE.throat, 0.55),
];
beforeEach(fakePaths);
afterEach(() => {
    vi.unstubAllGlobals();
});
interface Drawing {
    pose?: Partial<Pose>;
    look?: Partial<Look>;
    flies?: boolean;
    facing?: 1 | -1;
    metre?: number;
    light?: number;
    hangs?: number;
}
const draw = ({
    pose,
    look,
    flies = false,
    facing = 1,
    metre = 100,
    light = 1,
    hangs = 1,
}: Drawing = {}): Drawn[] => {
    const pen = new FakePen();
    drawSwallow(
        pen.context,
        {
            x: 500,
            y: 300,
            metre,
            facing,
            flies,
            hangs,
            look: { ...PLAIN, ...look },
            pose: { ...AT_EASE, ...pose },
        },
        PLUMAGE,
        light,
    );
    // The next one to draw finds it as it was.
    expect(pen.globalAlpha).toBe(1);
    return pen.log;
};
// The ends of its lines, without the bends.
const ends = (drawn: Drawn[]): [number, number][] =>
    drawn.flatMap(({ path = [] }) =>
        path.map((call) => call.slice(-2) as [number, number]),
    );
const highOf = (drawn: Drawn[]): number => {
    const ys = ends(drawn).map(([, y]) => y);
    return Math.max(...ys) - Math.min(...ys);
};
const topOf = (drawing: Drawing): number =>
    300 - Math.min(...ends(draw(drawing)).map(([, y]) => y));

// A line for each shape: its ink, then its points.
const told = (drawn: Drawn[]): string[] =>
    drawn.map(({ ink = '', path = [] }) =>
        [ink, ...path.map((call) => call.slice(1).join(' '))].join(' | '),
    );

it('sits with its feet on the wire, its tail under it', () => {
    const drawn = draw();
    expect(new Set(drawn.map(({ ink }) => ink))).toEqual(
        new Set([pale, dark, warm]),
    );
    expect(topOf({})).toBeGreaterThan(35);
    const ys = ends(drawn).map(([, y]) => y);
    expect(Math.max(...ys)).toBeGreaterThan(300 + 20);
    expect(told(drawn)).toMatchSnapshot();
});

// Each with a look of its own, for the whole drawing to depend on it.
it.each<[string, Drawing]>([
    [
        'looks at you, round, its feathers on end',
        {
            pose: { head: 0.1, fluff: 0.8, squash: 0.5, lean: 0.1 },
            look: { round: 1.4 },
        },
    ],
    [
        'preens, a wing hanging',
        {
            pose: { head: -1, nod: 0.8, droop: 1, ahead: 0.2 },
            look: { size: 0.9, fork: 1.5 },
        },
    ],
    [
        'flutters over the wire',
        {
            pose: { wings: 0.8, lift: 0.7, ahead: -0.3, lean: 0.2 },
            look: { back: 0.8, throat: 0.4 },
        },
    ],
    ['hangs from the wire', { pose: { roll: 3, nod: 0.5, head: 0.5 } }],
    [
        'flies with one wing behind it and one before',
        { flies: true, pose: { wings: 1 }, look: { round: 1.2, fork: 1.4 } },
    ],
])('%s', (_, drawing) => {
    expect(told(draw(drawing))).toMatchSnapshot();
});

it('has its wings up, then down', () => {
    for (const flies of [true, false]) {
        const tip = (wings: number): number =>
            ends(draw({ flies, pose: { wings } }).slice(-1))[1]?.[1] ?? NaN;
        expect(tip(1)).toBeLessThan(tip(0) - 30);
        expect(tip(-1)).toBeGreaterThan(tip(0) + 30);
    }
    // They fold as they go through the middle, and are folded without.
    expect(draw({ flies: true })).toEqual(
        draw({ flies: true, pose: { wings: 0 } }),
    );
    expect(draw({ pose: { wings: 0 } }).length).toBe(draw().length + 2);
});

it.each([true, false])('looks the other way (flies: %s)', (flies) => {
    const drawing = { flies, pose: { wings: 0.5, ahead: 0.3, roll: 0.4 } };
    const mirrored = ends(draw({ ...drawing, facing: -1 }));
    for (const [i, [x, y]] of ends(draw(drawing)).entries()) {
        expect(mirrored[i]?.[0]).toBeCloseTo(1000 - x);
        expect(mirrored[i]?.[1]).toBe(y);
    }
});

it('is as large as the scene and its look say', () => {
    expect(highOf(draw({ metre: 200 }))).toBeCloseTo(highOf(draw()) * 2, 0);
    expect(highOf(draw({ look: { size: 1.1 } }))).toBeCloseTo(
        highOf(draw()) * 1.1,
        1,
    );
});

it('sits lower or higher on the same feet', () => {
    const tail = (squash: number): number =>
        Math.max(...ends(draw({ pose: { squash } })).map(([, y]) => y));
    expect(topOf({ pose: { squash: 1 } })).toBeLessThan(topOf({}) - 5);
    expect(topOf({ pose: { squash: -1 } })).toBeGreaterThan(topOf({}) + 5);
    expect(tail(1)).toBe(tail(0));
});

it('shows less of its tail on what is flat, unless it flies', () => {
    const under = (drawing: Drawing): number =>
        Math.max(...ends(draw(drawing)).map(([, y]) => y)) - 300;
    expect(under({ hangs: 0.4 })).toBeCloseTo(under({}) * 0.4);
    expect(topOf({ hangs: 0.4 })).toBe(topOf({}));
    expect(under({ flies: true, hangs: 0.4 })).toBe(under({ flies: true }));
});

it('dims behind the text', () => {
    expect(new Set(draw({ light: 0.3 }).map(({ strong }) => strong))).toEqual(
        new Set([0.3]),
    );
});
