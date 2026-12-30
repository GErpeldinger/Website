import { expect, it, vi } from 'vitest';
import { holdCigarette } from '../../../../assets/game/director/hold_up';
import { rect } from '../dom';
import { cleanUpAfterEach, framesEvery, pointerLog } from './hand_fixture';

cleanUpAfterEach();

// How the hand raises it and lets go is in scenarios.test.ts, with the scenarios that ask for it.
it('does nothing when he, or his cigarette, is not on the page', () => {
    const frames = framesEvery(20);
    const seen = pointerLog('pointerdown');

    for (const html of [
        '<svg data-pose="stand"></svg>',
        '<svg class="lost-cigarette"></svg>',
    ]) {
        document.body.innerHTML = html;
        holdCigarette(() => 0);
        expect(frames.pending()).toBe(0);
    }

    expect(seen).toEqual([]);
});

it('is told where he is and how big he is drawn', () => {
    framesEvery(20);
    document.body.innerHTML =
        '<svg data-pose="stand"></svg><svg class="lost-cigarette"></svg>';
    const him = document.querySelector('[data-pose]');
    if (him) {
        him.getBoundingClientRect = (): DOMRect => rect(100, 200, 84, 108);
    }
    const height = vi.fn(() => 0);
    holdCigarette(height);

    expect(height).toHaveBeenCalledExactlyOnceWith({ x: 142, y: 254 }, 1.5);
});
