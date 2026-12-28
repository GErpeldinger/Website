import { describe, expect, it } from 'vitest';
import comments from '../../../../../assets/game/activities/monkey/comments';
import lazyRebuild from '../../../../../assets/game/activities/monkey/lazy_rebuild';
import sit from '../../../../../assets/game/activities/monkey/sit';
import { restful } from './sit/restful';
import { grabbed, pieces, stage, type LiveContext, type Stage } from './stage';

// The stage names a behaviour by its key, as the registry does by its file.
const lazy = { lazy_rebuild: lazyRebuild };

// The visitor has been quiet for a while, in that world.
const leftAlone = (context: LiveContext): Stage => {
    const s = stage(lazy, { context });
    s.events.emit('visitor.idle', undefined);
    return s;
};

// He takes the first loose piece and puts it home.
const putHome = ({ motor }: Stage, context: LiveContext): void => {
    motor.finish();
    context.loosePieces = context.loosePieces?.slice(1);
    motor.finish();
};

describe('the monkey tidying up on his own', () => {
    it('starts when the visitor has been quiet and a piece is broken, and walks', () => {
        const { motor, log } = leftAlone({
            visitorIdle: true,
            monkeyX: 0,
            loosePieces: pieces(100),
        });

        expect(log).toEqual(['+monkey/lazy_rebuild', 'lazyBack']);
        expect(motor.requests).toEqual([
            { type: 'carry', piece: 0, pace: 'walk' },
        ]);
    });

    it('says so even right after another line, at the start and at the end', () => {
        const context: LiveContext = {
            visitorIdle: true,
            monkeyX: 0,
            loosePieces: pieces(100),
        };
        const s = stage({ ...lazy, comments }, { context });
        s.events.emit('item.grabbed', grabbed);

        s.events.emit('visitor.idle', undefined);
        putHome(s, context);

        expect(s.log).toContain('lazyBack');
        expect(s.log).toContain('lazyDone');
    });

    it.each<[string, LiveContext]>([
        ['nothing is broken', { visitorIdle: true, loosePieces: [] }],
        ['the pieces are not known', { visitorIdle: true }],
        [
            'the visitor is back',
            { visitorIdle: false, loosePieces: pieces(100) },
        ],
        ['nobody says he is quiet', { loosePieces: pieces(100) }],
        [
            'motion is reduced',
            {
                visitorIdle: true,
                loosePieces: pieces(100),
                reducedMotion: true,
            },
        ],
    ])('does nothing when %s', (_when, context) => {
        const { motor, log } = leftAlone(context);

        expect(log).toEqual([]);
        expect(motor.requests).toEqual([]);
    });

    it('starts when reduced motion is explicitly off', () => {
        const { motor } = leftAlone({
            visitorIdle: true,
            loosePieces: pieces(100),
            reducedMotion: false,
        });

        expect(motor.requests).toHaveLength(1);
    });
});

describe('the lazy rebuild’s rest', () => {
    it('comes with a grumble after every second piece, and he says so when done', () => {
        const context: LiveContext = {
            visitorIdle: true,
            monkeyX: 0,
            loosePieces: pieces(100, 200, 300),
        };
        const s = leftAlone(context);
        const { motor, log, advance } = s;
        advance(2000);
        putHome(s, context);
        // The first piece is home: no rest yet.
        expect(motor.requests.at(-1)).toMatchObject({
            type: 'carry',
            piece: 1,
        });
        advance(2000);

        putHome(s, context);

        expect(log).toEqual(['+monkey/lazy_rebuild', 'lazyBack', 'lazy']);
        // He is resting: the next piece is not asked for until the rest is over.
        expect(motor.requests).toHaveLength(4);
        advance(2199);
        expect(motor.requests).toHaveLength(4);
        advance(1);
        expect(motor.requests.at(-1)).toMatchObject({
            type: 'carry',
            piece: 2,
        });
        putHome(s, context);
        expect(log.slice(-2)).toEqual([
            'lazyDone',
            '-monkey/lazy_rebuild:done',
        ]);
    });

    it('is skipped after the last piece, even the second', () => {
        const context: LiveContext = {
            visitorIdle: true,
            monkeyX: 0,
            loosePieces: pieces(100, 200),
        };
        const s = leftAlone(context);
        s.advance(2000);

        putHome(s, context);
        putHome(s, context);

        expect(s.log).toEqual([
            '+monkey/lazy_rebuild',
            'lazyBack',
            'lazyDone',
            '-monkey/lazy_rebuild:done',
        ]);
    });
});

describe('what he does once he is done', () => {
    const tidied = (over: LiveContext): Stage => {
        const context: LiveContext = {
            ...restful,
            visitorIdle: true,
            loosePieces: pieces(100),
            roll: 0,
            ...over,
        };
        const s = stage({ ...lazy, sit }, { context });
        s.events.emit('visitor.idle', undefined);
        putHome(s, context);
        return s;
    };

    it.each([0, 0.49])('is going to sit down, half of the time: %f', (roll) => {
        const { log, motor } = tidied({ roll });

        expect(log).toContain('sitDown');
        expect(log).not.toContain('lazyDone');
        expect(motor.requests.at(-1)).toEqual({
            type: 'visit',
            place: 'armchair',
        });
    });

    it.each<[string, LiveContext]>([
        ['the other half', { roll: 0.5 }],
        ['without a roll', { roll: undefined }],
        ['when he has nowhere to sit', { places: [] }],
        ['without his cigarette', { hasCigarette: false }],
    ])('is only saying that he is done, %s', (_when, over) => {
        const { log, motor } = tidied(over);

        expect(log).toContain('lazyDone');
        expect(log).not.toContain('sitDown');
        expect(motor.requests.at(-1)).toMatchObject({ type: 'place' });
    });
});
