import { beforeEach, describe, expect, it } from 'vitest';
import { slideIntoName } from '../../../../assets/game/director/climbs';
import { rect } from '../dom';
import {
    cleanUpAfterEach,
    framesEvery,
    place,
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

describe('sliding him into a hole in the name', () => {
    it('pulls the widest letter down out of it, then lets him go a little above its middle', () => {
        place({ physics: 'letter' }, rect(0, 100, 40, 80));
        place({ physics: 'letter' }, rect(40, 100, 90, 80));
        place({ physics: 'letter' }, rect(130, 100, 60, 80));
        place({ physics: 'block' }, rect(0, 300, 400, 40));
        place({ pose: 'stand' }, rect(300, 600, 40, 70));

        expect(slideIntoName()).toBeUndefined();

        expect(seen).toEqual([['pointerdown', 85, 140]]);
        frames.step(40);
        expect(seen.slice(1)).toEqual([
            ['pointerup', 85, 470],
            ['pointerdown', 320, 635],
        ]);
        frames.step(40);
        expect(seen.slice(3)).toEqual([['pointerup', 85, 120]]);
        expect(frames.pending()).toBe(0);
    });

    it('gives the letter time to fall before it takes him', () => {
        place({ physics: 'letter' }, rect(0, 0, 40, 80));
        place({ pose: 'stand' });

        slideIntoName();
        while (seen.length < 2) {
            frames.step(1);
        }

        frames.step(11);
        expect(seen).toHaveLength(2);
        frames.step(1);
        expect(seen).toHaveLength(3);
    });

    it('says so when he or the name is not on the page', () => {
        place({ pose: 'stand' });
        expect(slideIntoName()).toBe('There is no name on the page.');

        document.body.innerHTML = '';
        place({ physics: 'letter' });
        expect(slideIntoName()).toBe('The monkey is not on the page.');
        expect(seen).toEqual([]);
    });
});
