import { describe, expect, it } from 'vitest';
import caught from '../../../../../assets/game/activities/monkey/caught';
import comments from '../../../../../assets/game/activities/monkey/comments';
import rebuild from '../../../../../assets/game/activities/monkey/rebuild';
import type { GameEvents } from '../../../../../assets/game/events/game_events';
import { pieces, stage, type LiveContext, type Stage } from './stage';

const letter = { id: 0, kind: 'letter' } as const;

// The visitor catches a piece on its way home: the world says both.
const grab = ({ events }: Stage): void => {
    const grabbed: GameEvents['item.grabbed'] = {
        ...letter,
        at: { x: 0, y: 0 },
        ofName: false,
    };
    events.emit('item.caught', letter);
    events.emit('item.grabbed', grabbed);
};

const catching = (over: LiveContext): Stage => {
    const s = stage(
        { caught, comments },
        { context: { running: ['monkey/rebuild'], ...over } },
    );
    grab(s);
    return s;
};
const times = (n: number): LiveContext => ({
    caughtSince: { 'monkey/rebuild': n },
});

describe('the monkey seeing a piece caught on its way home', () => {
    it.each([
        [1, 'caught', 'scared', 900],
        [2, 'caughtAgain', 'cross', 1500],
        [3, 'caughtEnough', 'cross', 2500],
    ])(
        'the time number %i: says so with a look, and no other word',
        (n, line, mood, ms) => {
            const { log, motor } = catching(times(n));

            expect(log.slice(0, 2)).toEqual(['+monkey/caught', line]);
            expect(log).not.toContain('letter');
            expect(motor.requests).toEqual([{ type: 'mood', mood, ms }]);
            expect(motor.layers).toEqual(['overlay']);
        },
    );

    it('says so even though he has just spoken', () => {
        const s = stage(
            { caught, comments },
            { context: { running: ['monkey/rebuild'], ...times(1) } },
        );
        s.events.emit('tornado.started', { x: 0 });

        grab(s);

        expect(s.log).toContain('stormTool');
        expect(s.log).toContain('caught');
    });

    it('then lets it go: only the usual word for a piece in hand is left', () => {
        const { log, motor } = catching(times(4));

        expect(log).not.toContain('+monkey/caught');
        expect(log).toContain('letter');
        expect(motor.requests).toEqual([]);
    });

    it('counts from the last rebuild asked for, a hurried one included', () => {
        expect(
            catching({
                running: ['monkey/hurry'],
                caughtSince: { 'monkey/rebuild': 8, 'monkey/hurry': 2 },
            }).log,
        ).toContain('caughtAgain');
        expect(
            catching({
                caughtSince: { 'monkey/rebuild': 1, 'monkey/hurry': 9 },
            }).log,
        ).toContain('caught');
    });

    it.each<[string, LiveContext]>([
        ['while he flees', { ...times(1), running: ['monkey/flee'] }],
        // `lazy_stop` answers that one.
        ['on his own time', { ...times(1), running: ['monkey/lazy_rebuild'] }],
        ['when nothing says how often', {}],
    ])('says nothing of it %s', (_when, over) => {
        expect(catching(over).log).not.toContain('+monkey/caught');
    });

    it('is startled when the director starts it', () => {
        const { brain, log } = stage({ caught });

        brain.start('monkey/caught');

        expect(log).toEqual(['+monkey/caught', 'caught']);
    });

    it('goes on with what he was doing', () => {
        const context: LiveContext = {
            monkeyX: 0,
            loosePieces: pieces(100),
            ...times(1),
        };
        const s = stage({ caught, rebuild }, { context });
        s.events.emit('rebuild.requested', undefined);
        context.running = ['monkey/rebuild'];

        grab(s);

        expect(s.motor.cancelled).toEqual([]);
        expect(s.brain.snapshot()).toMatchObject({
            body: 'monkey/rebuild',
            overlays: ['monkey/caught'],
        });
    });
});
