import { describe, expect, it, vi } from 'vitest';
import {
    after,
    centre,
    fire,
    letGo,
    moveBy,
    nextFrame,
    now,
    sizeOf,
    slide,
    take,
} from '../../../../assets/game/director/hand';
import { rect } from '../dom';
import {
    cleanUpAfterEach,
    framesEvery,
    place,
    pointerLog,
} from './hand_fixture';

const MOVES = ['pointerdown', 'pointermove', 'pointerup'];

// An element 100 by 40, its centre at (150, 70).
const target = (): HTMLElement => place({}, rect(100, 50, 100, 40));

cleanUpAfterEach();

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
            isPrimary: true,
            pointerType: 'mouse',
            button: 0,
            clientX: 12,
            clientY: 34,
        });
    });

    it('finds the middle of an element on the screen', () => {
        expect(centre(target())).toEqual({ x: 150, y: 70 });
    });

    it('measures how big he is drawn by his art, 72 px tall', () => {
        const him = place({ pose: 'stand' }, rect(0, 0, 84, 108));
        expect(sizeOf(him)).toBe(1.5);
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

    it('slides an element to a point at 0.3 px per ms, and lets go once it has rested there', () => {
        const frames = framesEvery(100);
        const seen = pointerLog(...MOVES);
        const then = vi.fn();

        // From (150, 58), where it has it: 50 px away.
        slide(target(), { x: 190, y: 88 }, then);

        frames.step(1);
        expect(seen.slice(2)).toEqual([['pointermove', 174, 76]]);
        frames.step(1);
        expect(seen.slice(3)).toEqual([['pointermove', 190, 88]]);
        frames.step(2);
        expect(seen).toHaveLength(4);
        expect(then).not.toHaveBeenCalled();
        frames.step(1);
        expect(seen.slice(4)).toEqual([['pointerup', 190, 88]]);
        expect(then).toHaveBeenCalledOnce();
        expect(frames.pending()).toBe(0);
    });

    it('is there on the frame that takes it exactly to the point', () => {
        const frames = framesEvery(100);
        const seen = pointerLog(...MOVES);

        slide(target(), { x: 150, y: 88 });

        frames.step(4);
        expect(seen.slice(2)).toEqual([
            ['pointermove', 150, 88],
            ['pointerup', 150, 88],
        ]);
    });

    it('slides it with nothing to do next, and from where it already is', () => {
        const frames = framesEvery(100);
        const seen = pointerLog('pointerup');

        slide(target(), { x: 150, y: 58 });

        frames.step(4);
        expect(seen).toEqual([['pointerup', 150, 58]]);
        expect(frames.pending()).toBe(0);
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
