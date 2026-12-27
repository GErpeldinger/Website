import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    after,
    centre,
    fire,
    letGo,
    moveBy,
    nextFrame,
    now,
    take,
} from '../../../../assets/game/director/hand';
import { rect } from '../dom';
import { framesEvery, pointerLog } from './hand_fixture';

const MOVES = ['pointerdown', 'pointermove', 'pointerup'];

// An element 100 by 40, its centre at (150, 70).
const target = (): HTMLElement => {
    const element = document.createElement('p');
    element.getBoundingClientRect = (): DOMRect => rect(100, 50, 100, 40);
    document.body.append(element);
    return element;
};

afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('the director’s hand', () => {
    it('presses with the main button of a mouse, for the whole page to hear', () => {
        const heard: PointerEvent[] = [];
        const stop = new AbortController();
        window.addEventListener('pointerdown', (event) => heard.push(event), {
            signal: stop.signal,
        });

        fire(target(), 'pointerdown', { x: 12, y: 34 });
        stop.abort();

        expect(heard).toHaveLength(1);
        expect(heard[0]).toMatchObject({
            pointerId: 1,
            pointerType: 'mouse',
            button: 0,
            clientX: 12,
            clientY: 34,
        });
    });

    it('finds the middle of an element on the screen', () => {
        expect(centre(target())).toEqual({ x: 150, y: 70 });
    });

    it('drags from the middle, a move a frame, then lets go where it is', () => {
        const frames = framesEvery(20);
        const seen = pointerLog(...MOVES);

        moveBy(target(), { x: 5, y: -3 }, 2);

        expect(seen).toEqual([['pointerdown', 150, 70]]);
        frames.step(1);
        expect(seen.slice(1)).toEqual([['pointermove', 155, 67]]);
        frames.step(2);
        expect(seen.slice(2)).toEqual([
            ['pointermove', 160, 64],
            ['pointerup', 160, 64],
        ]);
        expect(frames.pending()).toBe(0);
    });

    it('closes on an element, far enough for the press to take hold, and opens where it is', () => {
        const seen = pointerLog(...MOVES);

        const at = take(target());
        letGo(at);

        expect(at).toEqual({ x: 150, y: 58 });
        expect(seen).toEqual([
            ['pointerdown', 150, 70],
            ['pointermove', 150, 58],
            ['pointerup', 150, 58],
        ]);
    });

    it('waits by the browser’s clock, however many frames it takes', () => {
        const frames = framesEvery(40);
        const then = vi.fn();
        const start = now();

        after(100, then);

        frames.step(2);
        expect(then).not.toHaveBeenCalled();
        frames.step(1);
        expect(then).toHaveBeenCalledOnce();
        expect(now() - start).toBe(120);
        expect(frames.pending()).toBe(0);
    });

    it('acts on the next frame', () => {
        const frames = framesEvery(20);
        const act = vi.fn();

        nextFrame(act);

        expect(act).not.toHaveBeenCalled();
        frames.step(1);
        expect(act).toHaveBeenCalledOnce();
    });
});
