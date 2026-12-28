import { expect, it } from 'vitest';
import { holdCigarette } from '../../../../assets/game/director/hold_up';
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
