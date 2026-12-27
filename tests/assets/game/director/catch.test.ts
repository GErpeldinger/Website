import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { catchFlying } from '../../../../assets/game/director/catch';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import { rect } from '../dom';
import { framesEvery, pointerLog, type Seen } from './hand_fixture';

// A piece of the page 20 px wide, its middle at (x, 500) to begin with, that moves up by `rise` px a
// frame. The world says it is caught when the hand presses on it, unless he carries it.
const piece = (
    events: EventBus<GameEvents>,
    x: number,
    rise: number,
    { state = 'loose', carried = false } = {},
): void => {
    const element = document.createElement('i');
    element.dataset.state = state;
    let y = 500 + rise;
    element.getBoundingClientRect = (): DOMRect =>
        rect(x - 10, (y -= rise) - 10, 20, 20);
    element.addEventListener('pointerdown', () => {
        if (!carried) {
            events.emit('item.caught', { id: 0, kind: 'letter' });
        }
    });
    document.body.append(element);
};

let events: EventBus<GameEvents>;
let frames: ReturnType<typeof framesEvery>;
let seen: Seen;

beforeEach(() => {
    events = new EventBus<GameEvents>();
    frames = framesEvery(100);
    seen = pointerLog('pointerdown', 'pointerup');
});

afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('the hand that catches pieces in the air', () => {
    it('takes one that rises, from the second look on, and keeps it for 1.2 s', () => {
        piece(events, 300, 3);

        catchFlying(events, 1);

        frames.step(1);
        expect(seen).toEqual([]);
        frames.step(1);
        // Asked where it is once more as the hand closes, it has moved again.
        expect(seen).toEqual([['pointerdown', 300, 494]]);
        frames.step(11);
        expect(seen).toHaveLength(1);
        frames.step(1);
        expect(seen[1]?.[0]).toBe('pointerup');
        expect(frames.pending()).toBe(0);
    });

    it('leaves those that lie, rise too slowly, or are home', () => {
        piece(events, 100, 0);
        piece(events, 200, 2.9);
        piece(events, 300, 9, { state: 'pinned' });

        catchFlying(events, 1);
        frames.step(50);

        expect(seen).toEqual([]);
    });

    it('opens at once on one he carries, and goes on looking', () => {
        piece(events, 100, 9, { carried: true });
        piece(events, 200, 9);

        catchFlying(events, 1);
        frames.step(2);

        expect(seen.map(([type, x]) => [type, x])).toEqual([
            ['pointerdown', 100],
            ['pointerup', 100],
            ['pointerdown', 200],
        ]);
    });

    it('catches as many as it is asked, one at a time', () => {
        piece(events, 100, 5);
        piece(events, 200, 5);

        catchFlying(events, 2);
        frames.step(60);

        expect(seen.map(([type]) => type)).toEqual([
            'pointerdown',
            'pointerup',
            'pointerdown',
            'pointerup',
        ]);
        expect(frames.pending()).toBe(0);
    });

    it('does not take one he carries for a second catch', () => {
        piece(events, 100, 5);
        catchFlying(events, 2);
        frames.step(2);
        document.body.innerHTML = '';
        piece(events, 200, 5, { carried: true });
        frames.step(12);
        const before = seen.length;

        frames.step(3);

        expect(seen.slice(before, before + 2).map(([type]) => type)).toEqual([
            'pointerdown',
            'pointerup',
        ]);
        expect(frames.pending()).toBe(1);
    });

    it('gives up after 30 s', () => {
        catchFlying(events, 1);

        frames.step(299);
        expect(frames.pending()).toBe(1);
        frames.step(1);
        expect(frames.pending()).toBe(0);
    });

    it('stops listening once it is done', () => {
        const off = vi.fn();
        vi.spyOn(events, 'on').mockReturnValue(off);

        catchFlying(events, 0);

        expect(off).toHaveBeenCalledOnce();
        expect(frames.pending()).toBe(0);
    });
});
