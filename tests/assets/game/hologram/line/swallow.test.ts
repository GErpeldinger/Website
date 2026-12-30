import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Swallow } from '../../../../../assets/game/hologram/line/birds';
import { drawSwallow } from '../../../../../assets/game/hologram/line/swallow';
import { tint } from '../../../../../assets/game/hologram/squirrel/pencil';
import { fakePaths, FakePen, type Drawn } from '../squirrel/fake_pen';

const PLUMAGE = { body: '#ffffff', back: '#334466', throat: '#cc3311' };
const [pale, dark, warm] = [
    tint(PLUMAGE.body, 0.9),
    tint(PLUMAGE.back, 0.7),
    tint(PLUMAGE.throat, 0.7),
];
beforeEach(fakePaths);
afterEach(() => {
    vi.unstubAllGlobals();
});
const draw = (over: Partial<Swallow> = {}, light = 1): Drawn[] => {
    const pen = new FakePen();
    drawSwallow(
        pen.context,
        { x: 500, y: 300, metre: 100, facing: 1, ...over },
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

it('sits with its feet on the wire, its tail under it', () => {
    const drawn = draw();
    expect(drawn.map(({ ink }) => ink)).toEqual([pale, dark, warm]);
    const ys = ends(drawn).map(([, y]) => y);
    expect(Math.min(...ys)).toBeLessThan(300 - 30);
    expect(Math.max(...ys)).toBeGreaterThan(300 + 20);
    expect(drawn).toMatchSnapshot();
});

it('flies with one wing behind it and one before', () => {
    const drawn = draw({ wings: 1 });
    expect(drawn.map(({ ink }) => ink)).toEqual([dark, pale, warm, dark]);
    expect(drawn).toMatchSnapshot();
});

it('folds its wings as they go through the middle', () => {
    expect(draw({ wings: 0.5 })).toMatchSnapshot();
});

it('has its wings up, then down', () => {
    const tip = (wings: number): number =>
        ends(draw({ wings }).slice(-1))[1]?.[1] ?? NaN;
    expect(tip(1)).toBeLessThan(300 - 30);
    expect(tip(0)).toBe(300);
    expect(tip(-1)).toBeGreaterThan(300 + 30);
});

it.each([undefined, 0.5])('looks the other way (wings: %s)', (wings) => {
    const over = wings === undefined ? {} : { wings };
    const mirrored = ends(draw({ ...over, facing: -1 }));
    for (const [i, [x, y]] of ends(draw(over)).entries()) {
        expect(mirrored[i]?.[0]).toBeCloseTo(1000 - x);
        expect(mirrored[i]?.[1]).toBe(y);
    }
});

it('is as large as the scene says', () => {
    const high = (metre: number): number => {
        const ys = ends(draw({ metre })).map(([, y]) => y);
        return Math.max(...ys) - Math.min(...ys);
    };
    expect(high(200)).toBeCloseTo(high(100) * 2, 0);
});

it('dims behind the text', () => {
    expect(draw({}, 0.3).map(({ strong }) => strong)).toEqual([0.3, 0.3, 0.3]);
});
