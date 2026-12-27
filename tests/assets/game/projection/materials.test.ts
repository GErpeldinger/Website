import { describe, expect, it } from 'vitest';
import {
    materials,
    type Material,
} from '../../../../assets/game/projection/materials';

const tone = (material: Material, u: number, v: number, y: number): number =>
    materials[material].screen?.tone(u, v, y) ?? NaN;

describe('materials', () => {
    it('shades a wall under its eaves and at its foot', () => {
        const middle = tone('render', 1, 1, 1);
        expect(middle).toBeCloseTo(0.345 + 0.07 * Math.sin(2.7));
        expect(tone('render', 1, 1, 2.5)).toBeCloseTo(middle * 0.55);
        expect(tone('render', 1, 1, -0.1)).toBeCloseTo(middle * 0.6);
        expect(tone('render', 1, 1, 3)).toBeCloseTo(middle);
    });

    it('folds a curtain', () => {
        expect(tone('curtain', 0, 0, 0)).toBe(0.125);
        expect(tone('curtain', Math.PI / 26, 0, 0)).toBeCloseTo(0.285);
        expect(tone('curtain', 0.05, 0, 0)).toBeCloseTo(0.1588);
        expect(tone('curtain', -0.05, 0, 0)).toBeCloseTo(0.1588);
    });

    it('streaks a pane with a slanted reflection', () => {
        const across = (material: Material, v: number): string =>
            Array.from({ length: 12 }, (_, i) =>
                tone(material, i / 8, v, 0) > 0.2 ? '/' : '.',
            ).join('');
        expect([0, 0.3, 0.6].map((v) => across('glass', v)))
            .toMatchInlineSnapshot(`
          [
            "....//......",
            "......//....",
            "/......./...",
          ]
        `);
        expect([0, 0.3, 0.6].map((v) => across('screen', v)))
            .toMatchInlineSnapshot(`
          [
            "...///......",
            ".//......../",
            "........//..",
          ]
        `);
    });

    it('lights a car from above', () => {
        expect(tone('paint', 0, 0, 0)).toBe(0.28);
        expect(tone('paint', 0, 0, 0.65)).toBeCloseTo(0.38);
        expect(tone('bonnet', 0.1, 0, 0)).toBeCloseTo(0.5967);
    });

    it('gives an even tone to the rest, between nothing and full light', () => {
        for (const { screen } of Object.values(materials)) {
            const value = screen?.tone(0.3, 0.7, 1) ?? 0.5;
            expect(value).toBeGreaterThan(0);
            expect(value).toBeLessThan(1);
        }
        expect(tone('fascia', 1, 2, 3)).toBe(0.82);
    });

    it('lights at night what is lit from the inside, and nothing else', () => {
        const lit = Object.entries(materials).filter(([, { lit }]) => lit);
        expect(lit.map(([name]) => name)).toEqual([
            'curtain',
            'glass',
            'pane',
            'lamp',
        ]);
        expect(materials.render.plaster).toBe(true);
    });
});
