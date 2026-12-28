import { beforeEach, describe, expect, it, vi } from 'vitest';
import { climbs } from '../../../../assets/game/director/climbs';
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

const bomb = vi.fn();
const run = (label: string): string | undefined =>
    climbs.find((climb) => climb.label === label)?.run({ bomb });
const slideIntoName = (): string | undefined =>
    run('Slide him into a hole in the name');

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

describe('holding on to the page in the hand', () => {
    it('drags him under the widest link, pulls him off it and lets him go', () => {
        place({ physics: 'link' }, rect(0, 400, 40, 40));
        place({ physics: 'link' }, rect(100, 400, 90, 40));
        place({ pose: 'stand' }, rect(300, 600, 40, 70));
        const moves = pointerLog('pointermove');

        expect(run('Drag him slowly past a link')).toBeUndefined();

        expect(seen).toEqual([['pointerdown', 320, 635]]);
        frames.step(12);
        expect(moves.at(-1)).toEqual(['pointermove', 145, 448]);
        // He is seen there for two seconds.
        frames.step(8);
        expect(moves.at(-1)).toEqual(['pointermove', 145, 448]);
        frames.step(36);
        expect(moves.at(-1)).toEqual(['pointermove', 145, 608]);
        expect(seen.slice(1)).toEqual([['pointerup', 145, 608]]);
    });

    it('hangs him from the widest letter, and lets go just before the bomb by him blows', () => {
        vi.stubGlobal('scrollX', 10);
        vi.stubGlobal('scrollY', 200);
        place({ physics: 'letter' }, rect(100, 100, 90, 80));
        place({ pose: 'stand' }, rect(300, 300, 40, 70));

        expect(run('Bomb while he hangs from the name')).toBeUndefined();

        while (bomb.mock.calls.length === 0) {
            frames.step(1);
        }
        expect(bomb).toHaveBeenCalledExactlyOnceWith({ x: 155, y: 348 });
        frames.step(12);
        expect(seen).toHaveLength(1);
        frames.step(2);
        expect(seen.slice(1)).toEqual([['pointerup', 145, 148]]);
    });

    it('says so when he, or what he would hold, is not on the page', () => {
        expect(run('Drag him slowly past a link')).toBe(
            'The monkey is not on the page.',
        );
        place({ pose: 'stand' });
        expect(run('Drag him slowly past a link')).toBe(
            'There is no link on the page.',
        );
        expect(run('Bomb while he hangs from the name')).toBe(
            'There is no name on the page.',
        );
    });
});

describe('sitting on a piece', () => {
    const sit = (): unknown => {
        const refused = run('He sits on what he stands on');
        frames.step(60);
        return refused ?? seen.at(-1);
    };
    const NOWHERE = 'There is no room for him on any piece.';

    it('lays him on the widest piece', () => {
        place({ physics: 'link' }, rect(100, 400, 90, 40));
        place({ physics: 'block' }, rect(300, 500, 200, 40));
        place({ physics: 'block', projected: '' }, rect(600, 400, 400, 40));
        place({ pose: 'stand' }, rect(300, 700, 40, 70));

        expect(sit()).toEqual(['pointerup', 400, 445]);
    });

    it.each([
        ['at his left', rect(100, 440, 279.9, 40)],
        ['at his right', rect(420.1, 440, 100, 40)],
        ['over his head', rect(300, 400, 200, 29.9)],
        ['under it', rect(300, 500.1, 199, 40)],
    ])('lays him where another piece is only %s', (_, other) => {
        place({ physics: 'block' }, rect(0, 500, 800, 40));
        place({ physics: 'block' }, other);
        place({ pose: 'stand' }, rect(300, 700, 40, 70));

        expect(sit()).toEqual(['pointerup', 400, 445]);
    });

    it.each([
        ['at his left', rect(100, 440, 280, 40)],
        ['at his right', rect(420, 440, 100, 40)],
        ['over his head', rect(300, 400, 200, 30)],
        ['behind him', rect(300, 500, 199, 40)],
    ])('looks for another where one is in his way, %s', (_, other) => {
        place({ physics: 'block' }, rect(0, 500, 800, 40));
        place({ physics: 'block' }, other);
        place({ pose: 'stand' }, rect(300, 700, 40, 70));

        expect(sit()).not.toEqual(['pointerup', 400, 445]);
    });

    it('says so when there is none, or no monkey', () => {
        place({ physics: 'link' }, rect(100, 400, 90, 40));
        expect(sit()).toBe(NOWHERE);
        document.body.replaceChildren();
        place({ pose: 'stand' }, rect(300, 700, 40, 70));
        expect(sit()).toBe(NOWHERE);
    });
});
