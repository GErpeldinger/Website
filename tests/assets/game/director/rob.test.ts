import { beforeEach, describe, expect, it } from 'vitest';
import { robTwice } from '../../../../assets/game/director/rob';
import { rect } from '../dom';
import {
    cleanUpAfterEach,
    framesEvery,
    pointerLog,
    type Seen,
} from './hand_fixture';

let frames: ReturnType<typeof framesEvery>;
let seen: Seen;

beforeEach(() => {
    frames = framesEvery(100);
    seen = pointerLog('pointerdown', 'pointerup');
});

cleanUpAfterEach();

const NONE = 'He has no lit cigarette in sight to take.';

// His picture, with the cigarette of his mouth hidden, and the one of his hand centred at (320, 640).
const him = (): SVGElement => {
    document.body.innerHTML =
        '<svg data-pose="smoke"><g class="cig-grip" style="visibility: hidden"/><g class="cig-grip"/></svg>';
    const [hidden, shown] = document.querySelectorAll('.cig-grip');
    if (!hidden || !shown) {
        throw new Error('He has no grip.');
    }
    hidden.getBoundingClientRect = (): DOMRect => rect(0, 0, 10, 10);
    shown.getBoundingClientRect = (): DOMRect => rect(315, 635, 10, 10);
    const svg = document.querySelector<SVGElement>('svg');
    if (!svg) {
        throw new Error('He is not there.');
    }
    return svg;
};

// It is pulled 12 px up as it is taken, then slid.
const THEFT = [
    ['pointerdown', 320, 640],
    ['pointerup', 330, 528],
];

describe('taking his cigarette right from him', () => {
    it('lets go of it over him, and does it again once he has smoked it for 1.5 s', () => {
        const monkey = him();
        expect(robTwice()).toBeUndefined();
        monkey.dataset.cigarette = 'lost';
        frames.step(10);
        expect(seen).toEqual(THEFT);

        frames.step(50);
        monkey.dataset.cigarette = 'unlit';
        frames.step(50);
        expect(seen).toHaveLength(2);

        delete monkey.dataset.cigarette;
        frames.step(15);
        expect(seen).toHaveLength(2);
        frames.step(12);
        expect(seen).toEqual([...THEFT, ...THEFT]);
        frames.step(10);
        expect(frames.pending()).toBe(0);
    });

    it('is not possible with none lit in sight', () => {
        expect(robTwice()).toBe(NONE);
        const monkey = him();
        monkey.dataset.cigarette = 'unlit';
        expect(robTwice()).toBe(NONE);
        delete monkey.dataset.cigarette;
        monkey.querySelectorAll('.cig-grip')[1]?.remove();
        expect(robTwice()).toBe(NONE);
        expect(seen).toEqual([]);
    });

    it('waits 20 s for him to light it, no more', () => {
        const monkey = him();
        robTwice();
        monkey.dataset.cigarette = 'lost';
        while (seen.length < 2) {
            frames.step(1);
        }

        frames.step(199);
        expect(frames.pending()).toBe(1);
        frames.step(1);
        expect(frames.pending()).toBe(0);
        expect(seen).toHaveLength(2);
    });
});
