import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const weightsIn = (file: string, pattern: RegExp): string[] =>
    [
        ...readFileSync(`assets/styles/${file}`, 'utf8').matchAll(pattern),
    ].flatMap(([, weight = '']) => weight);

describe('the font’s weights', () => {
    it('are those the styles may ask for, and three at most', () => {
        const files = weightsIn('fonts.css', /baloo-2-latin-(\d+)-normal/g);
        const faces = weightsIn('fonts.css', /font-weight: (\d+);/g);
        const tokens = weightsIn('tokens.css', /--weight-\w+: (\d+);/g);

        expect(files).toEqual(faces);
        expect(tokens).toEqual(faces);
        expect(faces.length).toBeLessThanOrEqual(3);
    });
});
