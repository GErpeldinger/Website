import { describe, expect, it } from 'vitest';
import type { Run } from '../../../../assets/game/brain/behaviour';
import {
    behaviour,
    fire,
    setup,
    walk,
    type Setup,
    type Walk,
} from './brain_fixture';

describe('the waiting activities', () => {
    it('runs the waiting ones by priority, then in the order they asked', () => {
        const s = setup([
            behaviour('current', { priority: 9 }),
            behaviour('late-low', { priority: 1, triggers: ['item.grabbed'] }),
            behaviour('high', { priority: 5, triggers: ['item.dropped'] }),
            behaviour('first-low', { priority: 1, triggers: ['item.thrown'] }),
        ]);

        fire(s);
        fire(s, 'item.grabbed');
        fire(s, 'item.dropped');
        fire(s, 'item.thrown');
        s.motor.finish();
        s.motor.finish();
        s.motor.finish();

        expect(s.log.filter((entry) => entry.startsWith('+'))).toEqual([
            '+current',
            '+high',
            '+late-low',
            '+first-low',
        ]);
    });

    it('asks again whether a waiting activity can still start, and drops it if not', () => {
        let allowed = true;
        const s = setup([
            behaviour('current', { priority: 9 }),
            behaviour('waiter', {
                priority: 1,
                triggers: ['item.dropped'],
                canStart: () => allowed,
            }),
            behaviour('next', { priority: 0, triggers: ['item.grabbed'] }),
        ]);

        fire(s);
        fire(s, 'item.dropped');
        fire(s, 'item.grabbed');
        allowed = false;
        s.motor.finish();

        expect(s.log).toEqual(['+current', '-current:done', '+next']);
        expect(s.brain.snapshot().waiting).toEqual([]);
    });

    it('reports a waiting activity whose canStart throws, and moves on', () => {
        let broken = false;
        const s = setup([
            behaviour('current', { priority: 9 }),
            behaviour('waiter', {
                priority: 1,
                triggers: ['item.dropped'],
                canStart: () => {
                    if (broken) {
                        throw new Error('late');
                    }
                    return true;
                },
            }),
        ]);

        fire(s);
        fire(s, 'item.dropped');
        broken = true;
        s.motor.finish();

        expect(s.errors.map(({ id }) => id)).toEqual(['waiter']);
        expect(s.brain.busy).toBe(false);
    });
});

describe('resuming', () => {
    const build = (): Setup & {
        outcomes: string[];
    } => {
        const outcomes: string[] = [];
        const s = setup([
            behaviour('rebuild', {
                priority: 5,
                resumes: true,
                *run(): Run<Walk> {
                    outcomes.push(`first:${yield walk(1)}`);
                    outcomes.push(`second:${yield walk(2)}`);
                },
            }),
            behaviour('flee', { priority: 9, triggers: ['item.dropped'] }),
            behaviour('chat', { priority: 1, triggers: ['item.grabbed'] }),
        ]);
        return { ...s, outcomes };
    };

    it('lets an interrupted activity that resumes go on once the stronger one ends, asking its request again', () => {
        const s = build();

        fire(s);
        s.motor.finish();
        fire(s, 'item.dropped');
        expect(s.brain.snapshot()).toMatchObject({
            body: 'flee',
            suspended: ['rebuild'],
        });
        s.motor.finish();

        expect(s.log).toEqual([
            '+rebuild',
            '-rebuild:interrupted',
            '+flee',
            '-flee:done',
            '+rebuild (resumed)',
        ]);
        // The second step was cut short and is asked again; the first is not repeated.
        expect(s.motor.requests).toEqual([walk(1), walk(2), walk(1), walk(2)]);
        s.motor.finish();
        expect(s.outcomes).toEqual(['first:done', 'second:done']);
        expect(s.log.at(-1)).toBe('-rebuild:done');
    });

    it('resumes before a waiting activity of lower priority, after one of higher', () => {
        const s = build();

        fire(s);
        fire(s, 'item.dropped');
        fire(s, 'item.grabbed');
        s.motor.finish();

        expect(s.log.at(-1)).toBe('+rebuild (resumed)');
        expect(s.brain.snapshot().waiting).toEqual(['chat']);
    });

    it('drops an activity that does not resume', () => {
        const s = setup([
            behaviour('rebuild', { priority: 5 }),
            behaviour('flee', { priority: 9, triggers: ['item.dropped'] }),
        ]);

        fire(s);
        fire(s, 'item.dropped');
        s.motor.finish();

        expect(s.log).toEqual([
            '+rebuild',
            '-rebuild:interrupted',
            '+flee',
            '-flee:done',
        ]);
        expect(s.brain.busy).toBe(false);
    });

    it('resumes in turn when interrupted twice', () => {
        const s = setup([
            behaviour('low', { priority: 1, resumes: true }),
            behaviour('mid', {
                priority: 5,
                resumes: true,
                triggers: ['item.dropped'],
            }),
            behaviour('high', { priority: 9, triggers: ['item.grabbed'] }),
        ]);

        fire(s);
        fire(s, 'item.dropped');
        fire(s, 'item.grabbed');
        s.motor.finish();
        s.motor.finish();

        expect(s.log.filter((entry) => entry.startsWith('+'))).toEqual([
            '+low',
            '+mid',
            '+high',
            '+mid (resumed)',
            '+low (resumed)',
        ]);
    });

    it('does not resume what an ambient behaviour gave way for', () => {
        const s = setup([
            behaviour('smoke', { kind: 'ambient', resumes: true }),
            behaviour('flee', { priority: 9, triggers: ['item.dropped'] }),
        ]);
        s.advance(5000);

        fire(s, 'item.dropped');
        s.motor.finish();

        expect(s.log.filter((entry) => entry.includes('smoke'))).toEqual([
            '+smoke',
            '-smoke:interrupted',
        ]);
    });
});
