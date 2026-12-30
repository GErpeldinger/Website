import { afterEach, describe, expect, it, vi } from 'vitest';
import { safeSides, watchSides } from '../../../../assets/game/page/safe_area';

describe('safeSides', () => {
    afterEach(() => {
        document.documentElement.removeAttribute('style');
    });

    it('is what the stylesheet has from the browser', () => {
        const { style } = document.documentElement;
        style.setProperty('--safe-left', '47px');
        style.setProperty('--safe-right', '12.5px');

        expect(safeSides()).toEqual({ left: 47, right: 12.5 });
    });

    it('is nothing before the stylesheet is there', () => {
        expect(safeSides()).toEqual({ left: 0, right: 0 });
    });
});

describe('watchSides', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('hears every change of either side, until it is stopped', () => {
        let change: (() => void) | undefined;
        const observe = vi.fn<(gauge: HTMLElement) => void>();
        const disconnect = vi.fn();
        vi.stubGlobal(
            'ResizeObserver',
            class {
                constructor(heard: () => void) {
                    change = heard;
                }
                observe = observe;
                disconnect = disconnect;
            },
        );
        const moved = vi.fn();

        const stop = watchSides(moved);

        // One size for each side: no change of the notch leaves both as they were.
        const gauge = observe.mock.calls[0]?.[0];
        expect(gauge?.isConnected).toBe(true);
        expect(gauge?.style.width).toBe('var(--safe-left)');
        expect(gauge?.style.height).toBe('var(--safe-right)');
        // It takes no room, and no press.
        expect(gauge?.style.position).toBe('fixed');
        expect(gauge?.style.visibility).toBe('hidden');
        change?.();
        expect(moved).toHaveBeenCalledOnce();

        stop();
        expect(disconnect).toHaveBeenCalledOnce();
        expect(gauge?.isConnected).toBe(false);
    });
});
