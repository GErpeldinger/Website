import { describe, expect, it, vi } from 'vitest';
import { measureBackdrop } from '../../../../assets/game/page/backdrop';
import type { Scenery } from '../../../../assets/game/ports/scenery';
import { ROOFS } from '../physics/roofs';

const page = (html: string): HTMLElement => {
    const root = document.createElement('main');
    root.innerHTML = html;
    root.querySelectorAll('[data-quiet]').forEach((element, index) => {
        vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(
            new DOMRect(10, 20 + 100 * index, 200, 30),
        );
    });
    return root;
};

describe('what is behind the pieces', () => {
    it('is the text he may not cover, where it is on the page', () => {
        const root = page(
            '<p data-quiet>One</p><p data-quiet>Two</p><p>No</p>',
        );
        expect(measureBackdrop(root, { x: 3, y: 400 }, undefined)).toEqual({
            roofs: undefined,
            texts: [
                { min: { x: 13, y: 420 }, max: { x: 213, y: 450 } },
                { min: { x: 13, y: 520 }, max: { x: 213, y: 550 } },
            ],
        });
    });

    it('is no text that is a piece, or made of them', () => {
        const root = page(`
            <h1 data-quiet><span data-physics="letter">A</span></h1>
            <p data-quiet data-physics="block">One</p>`);
        expect(measureBackdrop(root, { x: 0, y: 0 }, undefined).texts).toEqual(
            [],
        );
    });

    it('is the roofs the scenery shows', () => {
        const scenery = { roofs: ROOFS } as Partial<Scenery> as Scenery;
        const { roofs } = measureBackdrop(page(''), { x: 0, y: 0 }, scenery);
        expect(roofs).toBe(ROOFS);
    });
});
