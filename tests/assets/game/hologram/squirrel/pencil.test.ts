import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    sketch,
    tint,
} from '../../../../../assets/game/hologram/squirrel/pencil';
import { poses } from '../../../../../assets/game/hologram/squirrel/poses';
import light from '../../../../../assets/game/hologram/shaders/light.glsl?raw';
import { written } from '../shaders';
import { fakePaths, FakePen, type Drawn } from './fake_pen';

beforeEach(fakePaths);
afterEach(() => {
    vi.unstubAllGlobals();
});

const INKS = { coat: '#ff8000', belly: '#ffffff' };
const draw = (flipped = false, pixels = 1, turn = 1): Drawn[] => {
    const pen = new FakePen();
    sketch(
        { pen: pen.context, at: [50, 40], unit: 20 * pixels, pixels },
        { pose: poses.sit, turn, flipped },
        INKS,
    );
    return pen.log;
};
const arcs = ({ path = [] }: Drawn = { does: 'fill' }): number[][] =>
    path
        .filter(([name]) => name === 'arc')
        .map((arc) => arc.slice(1, 4) as number[]);
const mean = (values: number[]): number =>
    values.reduce((sum, value) => sum + value, 0) / values.length;

describe('tint', () => {
    it.each([
        ['#ff8000', 0, 'rgb(123 88 59 / 1)'],
        ['#ff8000', 0.25, 'rgb(208 118 29 / 1)'],
        ['#ff8000', 0.5, 'rgb(255 147 0 / 1)'],
        ['#ff8000', 0.75, 'rgb(255 184 73 / 1)'],
        ['#ff8000', 1, 'rgb(255 220 147 / 1)'],
        ['#204060', 0, 'rgb(15 57 105 / 1)'],
        ['#204060', 0.25, 'rgb(26 65 108 / 1)'],
        ['#204060', 0.75, 'rgb(101 129 156 / 1)'],
    ])('gives %s its light at a heat of %d', (light, heat, lit) => {
        expect(tint(light, heat)).toBe(lit);
    });

    it('lets through what is behind', () => {
        expect(tint('#ff8000', 1, 0.5)).toBe('rgb(255 220 147 / 0.5)');
    });

    it('is what the shaders do, before what the day adds', () => {
        const shader = written(light);
        for (const statement of [
            'vec3 tint(float heat, vec3 color) { vec3 low = color * 0.42 + vec3(0.0, 0.09, 0.2), high = mix(color, vec3(1.0), 0.5); return heat < 0.5 ? mix(low, color, heat * 2.0) : mix(color, high, heat * 2.0 - 1.0); }',
            'vec3 color = tint(mix(heat, 0.5, matte), dye(ink.x, warm)) * (1.15 + 0.05 * uColor * (1.0 - uNight));',
        ]) {
            expect(shader).toContain(statement);
        }
    });
});

describe('the sketch of the squirrel', () => {
    it('is an outline that glows, over a surface that half hides what is behind', () => {
        const drawn = draw();
        expect(drawn.map(({ does, ink, mode }) => [does, ink, mode])).toEqual([
            ['save', undefined, undefined],
            ['fill', tint(INKS.coat, 0.74, 0.18), 'source-over'],
            ['fill', tint(INKS.coat, 0.74), 'source-over'],
            ['fill', '#000', 'destination-out'],
            ['fill', tint(INKS.coat, 0, 0.55), 'source-over'],
            ['fill', tint(INKS.coat, 0.45, 0.5), 'source-over'],
            ['fill', tint(INKS.belly, 0.6, 0.8), 'source-over'],
            ['clip', undefined, undefined],
            ['fill', tint(INKS.coat, 0.8, 0.8), 'source-over'],
            ['fill', '#fff', 'source-over'],
            ['restore', undefined, undefined],
        ]);
        expect(drawn[7]?.path).toEqual(drawn[3]?.path);
    });

    it('has every limb in one path, larger for the glow and smaller inside', () => {
        const [, glow, line, inside] = draw();
        expect(line?.path).toMatchSnapshot();
        const radius = (drawn?: Drawn): number => arcs(drawn)[0]?.[2] ?? 0;
        expect(radius(glow) - radius(line)).toBeCloseTo(1.6);
        expect(radius(line) - radius(inside)).toBeCloseTo(1.15);
        // Its belly is one limb.
        expect(arcs(draw()[6])).toHaveLength(2);
    });

    it('stands on its feet, and looks the other way when it goes there', () => {
        const xs = (drawn: Drawn[]): number[] =>
            arcs(drawn[2]).map(([x = 0]) => x);
        const right = xs(draw());
        const left = xs(draw(true));
        for (const [i, x] of right.entries()) {
            expect((x + (left[i] ?? 0)) / 2).toBeCloseTo(50);
        }
        const bottom = arcs(draw()[2]).map(([, y = 0, r = 0]) => y + r);
        expect(Math.max(...bottom)).toBeGreaterThan(39);
        expect(Math.max(...bottom)).toBeLessThan(43);
    });

    it('is crossed by a screen of dots, sharp on a dense screen', () => {
        const dots = arcs(draw()[8]);
        expect(dots.slice(0, 2)).toEqual([
            [16, 6, 0.62],
            [18.8, 6, 0.62],
        ]);
        // Each row half a step aside.
        const second = dots.find(([, y]) => y !== 6);
        expect(second).toEqual([17.4, 8.24, 0.62]);
        const third = dots.find(([, y = 0]) => y > 9);
        expect(third?.[0]).toBe(16);
        expect(mean(dots.map(([x = 0]) => x))).toBeCloseTo(50, -1);
        expect(Math.max(...dots.map(([x = 0]) => x))).toBeGreaterThan(80);
        expect(Math.max(...dots.map(([, y = 0]) => y))).toBeGreaterThan(70);
        expect(arcs(draw(false, 2)[8])[0]?.[2]).toBe(1.24);
    });

    it('has an eye, that is never too small to see', () => {
        const [eye] = arcs(draw()[9]);
        expect(eye?.[2]).toBe(0.8);
        const [behind] = arcs(draw(false, 1, -1)[9]);
        expect(behind?.[0]).toBeLessThan(eye?.[0] ?? 0);
        const pen = new FakePen();
        sketch(
            { pen: pen.context, at: [0, 0], unit: 100, pixels: 1 },
            { pose: poses.sit, turn: 1, flipped: false },
            INKS,
        );
        expect(arcs(pen.log[9])[0]?.[2]).toBe(3.5);
    });

    it('is the same drawing, twice as sharp, on a dense screen', () => {
        const [once, twice] = [draw(), draw(false, 2)];
        for (const [i, drawn] of once.entries()) {
            const sharp = arcs(twice[i]);
            for (const [k, [x = 0, y = 0, radius = 0]] of arcs(
                drawn,
            ).entries()) {
                const [sharpX = 0, sharpY = 0, sharpRadius = 0] =
                    sharp[k] ?? [];
                expect(sharpX - 50).toBeCloseTo(2 * (x - 50), 1);
                expect(sharpY - 40).toBeCloseTo(2 * (y - 40), 1);
                expect(sharpRadius).toBeCloseTo(2 * radius, 1);
            }
        }
    });

    it('lifts the pen between two dots', () => {
        const path = draw()[8]?.path ?? [];
        expect(path.slice(0, 3).map(([name]) => name)).toEqual([
            'moveTo',
            'arc',
            'moveTo',
        ]);
    });
});
