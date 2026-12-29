import { describe, expect, it } from 'vitest';
import comments from '../../../../../assets/game/activities/monkey/comments';
import lazyRebuild from '../../../../../assets/game/activities/monkey/lazy_rebuild';
import sit from '../../../../../assets/game/activities/monkey/sit';
import { restful } from './sit/restful';
import { grabbed, pieces, stage, type LiveContext, type Stage } from './stage';

const VISIT = { type: 'visit', place: 'armchair' };

interface Resting extends Stage {
    context: LiveContext;
}

const done = (over: LiveContext = {}, others = {}): Resting => {
    const context: LiveContext = { ...restful, ...over };
    const s = stage({ sit, ...others }, { context });
    s.events.emit('chores.finished', undefined);
    return { ...s, context };
};

const seated = (): Resting => {
    const s = done();
    s.context.inBackground = true;
    s.motor.finish();
    return s;
};

describe('the monkey going to sit down', () => {
    it('says so, and goes', () => {
        const { log, motor } = done();

        expect(log).toEqual(['+monkey/sit', 'sitDown']);
        expect(motor.requests).toEqual([VISIT]);
    });

    it('says so even right after another line', () => {
        const context = { ...restful };
        const s = stage({ sit, comments }, { context });
        s.events.emit('item.grabbed', grabbed);

        s.events.emit('chores.finished', undefined);

        expect(s.log).toContain('sitDown');
    });

    it('neither says so nor goes when he cannot', () => {
        const { log, motor } = done({ places: [] });

        expect(log).toEqual([]);
        expect(motor.requests).toEqual([]);
    });

    it('gives up when he cannot get there', () => {
        const { log, motor } = done();
        motor.finish('failed');

        expect(log.at(-1)).toBe('-monkey/sit:done');
        expect(motor.requests).toHaveLength(1);
    });

    it('stays for 90 s, then comes back at a walk', () => {
        const { log, motor, advance } = seated();
        for (let half = 0; half < 179; half++) {
            advance(500);
        }
        expect(motor.requests).toEqual([VISIT]);
        advance(500);

        expect(motor.requests.at(-1)).toEqual({
            type: 'go',
            to: { x: 500 },
            pace: 'walk',
        });
        motor.finish();
        expect(log.at(-1)).toBe('-monkey/sit:done');
    });

    it('is over soon after he was taken from there', () => {
        const { context, log, motor, advance } = seated();
        advance(500);
        context.inBackground = false;
        advance(499);
        expect(log.at(-1)).toBe('sitDown');
        advance(1);

        expect(log.at(-1)).toBe('-monkey/sit:done');
        expect(motor.requests).toEqual([VISIT]);
    });

    it('asks nothing when nobody knows where he is', () => {
        const { context, motor, advance } = seated();
        context.monkeyX = undefined;
        for (let half = 0; half < 181; half++) {
            advance(500);
        }

        expect(motor.requests).toEqual([VISIT]);
    });

    it('gives way to his tidying', () => {
        const s = done({}, { lazy_rebuild: lazyRebuild });
        s.context.inBackground = true;
        s.motor.finish();
        Object.assign(s.context, {
            visitorIdle: true,
            loosePieces: pieces(100),
        });

        s.events.emit('visitor.idle', undefined);

        expect(s.motor.requests.at(-1)).toMatchObject({ type: 'carry' });
    });
});
