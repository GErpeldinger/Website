import { beforeEach, describe, expect, it, vi } from 'vitest';
import { climbs } from '../../../../assets/game/director/climbs';
import type { Point } from '../../../../assets/game/events/game_events';
import type { Perch } from '../../../../assets/game/physics/world';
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
let perches: Perch[] = [];
const perch = (from: number, to: number, y: number): Perch => ({
    x: (from + to) / 2,
    y,
    from,
    to,
});
const climb = vi.fn();
const run = (label: string): string | undefined =>
    climbs
        .find((each) => each.label === label)
        ?.run({
            bomb,
            climb,
            perches,
        });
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

describe('climbing', () => {
    beforeEach(() => {
        climb.mockClear();
        perches = [];
        perches = [];
        vi.stubGlobal('scrollX', 0);
        vi.stubGlobal('scrollY', 0);
    });

    it('is to the end of the first line of the name, or to the next letter there is a way to', () => {
        place({ pose: 'stand' });
        place({ physics: 'letter' }, rect(0, 100, 40, 80));
        place({ physics: 'letter' }, rect(40, 100, 90, 80));
        place({ physics: 'letter' }, rect(0, 200, 90, 80));
        perches = [perch(0, 60, 500), perch(20, 60, 210)];

        expect(run('Climb to the name')).toBeUndefined();

        const to = [
            { x: 85, y: 100 },
            { x: 20, y: 100 },
            { x: 45, y: 200 },
            { x: 40, y: 210 },
            { x: 30, y: 500 },
        ];
        expect(climb.mock.calls).toEqual([[to]]);
    });

    it('is to the highest place of the roof there is a way to', () => {
        place({ pose: 'stand' });
        perches = [
            perch(120, 160, 300),
            { ...perch(200, 240, 400), far: true },
            { ...perch(20, 60, 320), far: true },
        ];
        expect(run('Climb onto the roof')).toBeUndefined();

        const [to] = climb.mock.calls[0] as [Point[]];
        expect(to.slice(0, 2)).toMatchObject([
            { x: 40, y: 320 },
            { x: 220, y: 400 },
        ]);
    });

    it.each([
        ['"the photo"', { physics: 'block' }],
        ['the house', { quiet: '' }],
    ])(
        'is as high as he can go with no way there, and says so: %s',
        (what, data) => {
            place({ pose: 'stand' });
            place({ physics: 'letter' }, rect(0, 100, 40, 80));
            place(data, rect(200, 400, 100, 80));
            perches = [perch(200, 300, 600), perch(210, 290, 400)];

            expect(run('Climb to the name')).toBe(
                `No way to the name on a page this size: he goes as high as he can, to ${what}.`,
            );
            expect(climb.mock.calls).toEqual([
                [
                    [
                        { x: 20, y: 100 },
                        { x: 250, y: 400 },
                        { x: 250, y: 600 },
                    ],
                ],
            ]);
        },
    );

    it('takes him where there is a way within 40 px of it', () => {
        const isThere = (from: number, to: number, y: number): boolean => {
            document.body.innerHTML = '';
            place({ pose: 'stand' });
            place({ physics: 'letter' }, rect(180, 100, 40, 80));
            perches = [perch(from, to, y)];
            return run('Climb to the name') === undefined;
        };
        expect(isThere(240, 400, 140)).toBe(true);
        expect(isThere(241, 400, 100)).toBe(false);
        expect(isThere(20, 160, 60)).toBe(true);
        expect(isThere(20, 159, 100)).toBe(false);
        expect(isThere(180, 220, 141)).toBe(false);
        expect(isThere(180, 220, 59)).toBe(false);
    });

    it('names what he goes to by what has its top there, on a page scrolled away', () => {
        const nameAt = (x: number, y: number): string => {
            document.body.innerHTML = '';
            vi.stubGlobal('scrollX', 10);
            vi.stubGlobal('scrollY', 1000);
            place({ pose: 'stand' });
            place({ physics: 'letter' }, rect(0, -900, 40, 80));
            place({ physics: 'link' }, rect(190, -600, 100, 40)).textContent =
                ' Mail ';
            perches = [perch(x, x, y)];
            return (
                run('Climb to the name')?.replace(/^.* can, to /, '') ?? 'there'
            );
        };
        expect(nameAt(200, 440)).toBe('"Mail".');
        expect(nameAt(300, 360)).toBe('"Mail".');
        expect(nameAt(199, 400)).toBe('the house.');
        expect(nameAt(301, 400)).toBe('the house.');
        expect(nameAt(250, 441)).toBe('the house.');
        expect(nameAt(250, 359)).toBe('the house.');
    });

    it('is onto the roof by the way that is asked for, if it has it', () => {
        place({ pose: 'stand' });
        const byCar = 'Climb onto the roof by the car';
        const none =
            'There is nobody to climb, or no such way onto a roof on a page this size.';
        const pipe = { ...perch(20, 60, 320), far: true };
        perches = [
            pipe,
            { ...pipe, by: ['pipe'] },
            { ...perch(200, 240, 400), far: true, by: ['pipe', 'car awning'] },
        ];
        expect(run(byCar)).toBeUndefined();
        const [to, by] = climb.mock.calls[0] as [Point[], string];
        expect(to[0]).toMatchObject({ x: 220, y: 400 });
        expect(by).toBe('car awning');

        perches = [pipe];
        expect(run(byCar)).toBe(none);
    });

    it('is after a second theft, for which he must have his cigarette', () => {
        expect(run('Take his cigarette from him twice')).toBe(
            'He has no lit cigarette in sight to take.',
        );
    });

    it('says so when there is nothing he can climb', () => {
        place({ pose: 'stand' });
        place({ physics: 'letter' }, rect(0, 100, 40, 80));
        expect(run('Climb to the name')).toBe(
            'There is nothing low enough to climb on this page.',
        );
    });

    it('says so when he, the name or the hologram is missing', () => {
        const noName = 'There is nobody to climb, or no name on the page.';
        const noRoof =
            'There is nobody to climb, or no roof in sight with room for him.';
        place({ physics: 'letter' });
        perches = [perch(0, 60, 500)];
        expect(run('Climb to the name')).toBe(noName);
        expect(run('Climb onto the roof')).toBe(noRoof);

        document.body.innerHTML = '';
        place({ pose: 'stand' });
        perches = [];
        expect(run('Climb to the name')).toBe(noName);
        expect(run('Climb onto the roof')).toBe(noRoof);
        expect(climb).not.toHaveBeenCalled();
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
    const NOWHERE = 'There is nobody to sit, or nothing to sit on.';

    it('lays him on the widest piece', () => {
        place({ physics: 'link' }, rect(100, 400, 90, 40));
        place({ physics: 'block' }, rect(300, 500, 200, 40));
        place({ physics: 'block', projected: '' }, rect(600, 400, 400, 40));
        place({ pose: 'stand' }, rect(300, 700, 40, 70));

        expect(sit()).toEqual(['pointerup', 400, 445]);
    });

    it('says so when there is none, or no monkey', () => {
        place({ physics: 'link' }, rect(100, 400, 90, 40));
        expect(sit()).toBe(NOWHERE);
        document.body.replaceChildren();
        place({ pose: 'stand' }, rect(300, 700, 40, 70));
        expect(sit()).toBe(NOWHERE);
    });
});
