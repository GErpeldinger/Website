import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Clock } from '../../../../assets/game/clock/clock';
import { Scorches } from '../../../../assets/game/page/scorches';
import { pass } from '../clock/pass';

let clock: Clock;
beforeEach(() => {
    clock = new Clock();
});
afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

const marks = (): HTMLElement[] =>
    Array.from(document.body.querySelectorAll<HTMLElement>('[data-scorch]'));
const lefts = (): string[] => marks().map(({ style }) => style.left);
const burnt = (limit: number, ...xs: number[]): Scorches => {
    const scorches = new Scorches(document.body, clock, limit);
    for (const x of xs) {
        scorches.add({ x, y: 100 });
    }
    return scorches;
};

describe('Scorches', () => {
    it('burns a 170 px mark centred on the blast, that nobody can click', () => {
        burnt(12).add({ x: 300, y: 500 });

        const [mark] = marks();
        expect(marks()).toHaveLength(1);
        expect(mark?.style.position).toBe('absolute');
        expect(mark?.style.left).toBe('215px');
        expect(mark?.style.top).toBe('415px');
        expect(mark?.style.width).toBe('170px');
        expect(mark?.style.height).toBe('170px');
        expect(mark?.getAttribute('data-scorch')).toBe('');
        expect(mark?.parentElement?.getAttribute('aria-hidden')).toBe('true');
    });

    it('fades each by itself, and takes it off the page 13 s after its blast', () => {
        const scorches = burnt(12, 100);
        expect(marks()[0]?.style.animationDuration).toBe('13000ms');
        pass(clock, 5000);
        scorches.add({ x: 200, y: 100 });
        pass(clock, 7999);
        expect(lefts()).toEqual(['15px', '115px']);
        pass(clock, 1);
        expect(lefts()).toEqual(['115px']);
        pass(clock, 5000);
        expect(document.body.innerHTML).toBe('');
    });

    it('keeps them in one layer, whose darkness has an end, and that never moves', () => {
        const put = vi.spyOn(document.body, 'append');
        const scorches = burnt(12, 100, 100);
        // Again, it would start the fades over.
        expect(put).toHaveBeenCalledTimes(1);
        const layer = document.querySelector('[data-scorches]');
        expect(document.body.childNodes).toHaveLength(1);
        expect(layer?.getAttribute('data-scorches')).toBe('');
        expect(layer?.children).toHaveLength(2);
        pass(clock, 13_000);
        scorches.add({ x: 100, y: 100 });
        expect(document.querySelector('[data-scorches]')).toBe(layer);
        expect(layer?.children).toHaveLength(1);
    });

    it('keeps the newest marks only, and exactly its limit', () => {
        const scorches = burnt(2, 100, 200);
        expect(lefts()).toEqual(['15px', '115px']);
        scorches.add({ x: 300, y: 100 });
        expect(lefts()).toEqual(['115px', '215px']);
        // The one that is gone counts for nothing any more.
        pass(clock, 13_000);
        expect(marks()).toEqual([]);
        expect(clock.next()).toBeUndefined();
    });

    it('wipes every mark on clear, and starts afresh', () => {
        const scorches = burnt(2, 100, 200);

        scorches.clear();
        expect(document.body.innerHTML).toBe('');
        expect(clock.next()).toBeUndefined();

        scorches.add({ x: 300, y: 100 });
        scorches.add({ x: 400, y: 100 });
        expect(marks()).toHaveLength(2);
    });
});
