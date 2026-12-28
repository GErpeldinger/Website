import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Cracks } from '../../../../assets/game/page/cracks';

let cracks: Cracks;
beforeEach(() => {
    cracks = new Cracks(document.body);
});
afterEach(() => {
    document.body.innerHTML = '';
});

const marks = (): SVGElement[] => [
    ...document.body.querySelectorAll<SVGElement>('[data-cracks]'),
];

describe('the cracks of a planted piece', () => {
    it('stand at the left side, 45 px past the cut up and down, for nobody to click or hear', () => {
        cracks.add(3, { x: 0, y: 400 }, 60);

        const [mark] = marks();
        expect(marks()).toHaveLength(1);
        expect(mark?.dataset.cracks).toBe('left');
        expect(mark?.getAttribute('aria-hidden')).toBe('true');
        expect(mark?.getAttribute('width')).toBe('60');
        expect(mark?.getAttribute('height')).toBe('150');
        expect(mark?.style.left).toBe('0px');
        expect(mark?.style.top).toBe('325px');
    });

    it('stand within the page at the right side', () => {
        cracks.add(3, { x: 1000, y: 400 }, 60);

        expect(marks()[0]?.dataset.cracks).toBe('right');
        expect(marks()[0]?.style.left).toBe('940px');
    });

    it('run from both ends of the cut, with splinters that fall from the lower one', () => {
        cracks.add(3, { x: 0, y: 400 }, 60);
        const from = (name: string): (string | null | undefined)[] =>
            [...document.querySelectorAll(name)].map((each) =>
                each.parentElement?.getAttribute('transform'),
            );
        const up = 'translate(0 45)';
        const down = 'translate(0 105) scale(1 -1)';

        expect(from('polyline')).toEqual([up, up, up, down, down, down]);
        expect(from('polygon')).toEqual([down, down, down]);
        for (const each of document.querySelectorAll('polyline, polygon')) {
            expect(each.getAttribute('points')).toMatch(/^(-?\d+,-?\d+ ?)+$/);
        }
        for (const splinter of document.querySelectorAll<SVGElement>(
            'polygon',
        )) {
            // Drawn upside down: down is up.
            expect(splinter.style.getPropertyValue('--dx')).toMatch(/^\d+px$/);
            expect(splinter.style.getPropertyValue('--dy')).toMatch(/^-\d+px$/);
        }
    });

    it('go with their piece, or all at once', () => {
        cracks.add(3, { x: 0, y: 400 }, 60);
        cracks.add(4, { x: 0, y: 200 }, 60);

        cracks.remove(9);
        expect(marks()).toHaveLength(2);
        cracks.remove(4);
        expect(marks().map(({ style }) => style.top)).toEqual(['325px']);
        cracks.add(5, { x: 0, y: 200 }, 60);
        cracks.clear();
        expect(marks()).toEqual([]);
        cracks.add(3, { x: 0, y: 400 }, 60);
        expect(marks()).toHaveLength(1);
    });
});
