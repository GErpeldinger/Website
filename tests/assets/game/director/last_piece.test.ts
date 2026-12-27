import { beforeEach, describe, expect, it } from 'vitest';
import { keepLast } from '../../../../assets/game/director/last_piece';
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

describe('the hand that keeps the last piece', () => {
    it('takes a broken one, and opens so long after he starts to wait for it', () => {
        place({ state: 'pinned' }, rect(100, 500, 20, 20));
        place({ state: 'loose' }, rect(200, 500, 20, 20));
        place({ state: 'loose' }, rect(300, 500, 20, 20));
        const him = place({ pose: 'stand' });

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
        place({ state: 'loose' });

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
