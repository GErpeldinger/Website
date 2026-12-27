import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepLast } from '../../../../assets/game/director/last_piece';
import { rect } from '../dom';
import { framesEvery, pointerLog, type Seen } from './hand_fixture';

const element = (data: DOMStringMap, x = 0): HTMLElement => {
    const added = document.createElement('i');
    Object.assign(added.dataset, data);
    added.getBoundingClientRect = (): DOMRect => rect(x, 500, 20, 20);
    document.body.append(added);
    return added;
};

let frames: ReturnType<typeof framesEvery>;
let seen: Seen;

beforeEach(() => {
    frames = framesEvery(100);
    seen = pointerLog('pointerdown', 'pointerup');
});

afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('the hand that keeps the last piece', () => {
    it('takes a broken one, and opens so long after he starts to wait for it', () => {
        element({ state: 'pinned' }, 100);
        element({ state: 'loose' }, 200);
        element({ state: 'loose' }, 300);
        const him = element({ pose: 'stand' });

        keepLast(1000);

        expect(seen).toEqual([['pointerdown', 210, 510]]);
        frames.step(100);
        expect(seen).toHaveLength(1);
        him.dataset.pose = 'impatient';
        frames.step(10);
        expect(seen).toHaveLength(1);
        frames.step(1);
        expect(seen[1]).toEqual(['pointerup', 210, 498]);
        expect(frames.pending()).toBe(0);
    });

    it('opens after a minute if he never waits for it', () => {
        element({ state: 'loose' });

        keepLast(1000);

        frames.step(599);
        expect(seen).toHaveLength(1);
        frames.step(1);
        expect(seen).toHaveLength(2);
        expect(frames.pending()).toBe(0);
    });

    it('does nothing on a page with nothing broken', () => {
        keepLast(1000);

        expect(seen).toEqual([]);
        expect(frames.pending()).toBe(0);
    });
});
