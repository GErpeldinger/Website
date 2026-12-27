import { describe, expect, it, vi } from 'vitest';
import type { Run, Step } from '../../../../assets/game/brain/behaviour';
import {
    CutShort,
    unlessCut,
    untilOver,
} from '../../../../assets/game/brain/cut_short';
import type { Outcome } from '../../../../assets/game/ports/motor';
import {
    behaviour,
    fire,
    setup,
    wait,
    walk,
    type Setup,
    type Walk,
} from './brain_fixture';

describe('an activity that resumes by choosing again', () => {
    // It plays the numbers it is given, one after the other: each is a list of steps.
    const loop = (
        ...numbers: Step<Walk>[][]
    ): Setup & { ends: unknown[]; tidied: () => void } => {
        const ends: unknown[] = [];
        const tidied = vi.fn();
        function* number(
            steps: Step<Walk>[],
        ): Generator<Step<Walk>, string, Outcome> {
            try {
                for (const step of steps) {
                    yield step;
                }
                return 'done';
            } finally {
                tidied();
            }
        }
        const s = setup([
            behaviour('loop', {
                priority: 5,
                resumes: 'choosing',
                *run(): Run<Walk> {
                    for (const steps of numbers) {
                        ends.push(yield* unlessCut(number(steps)));
                    }
                },
            }),
            behaviour('flee', {
                priority: 9,
                triggers: ['item.dropped'],
                *run(): Run<Walk> {
                    yield walk(9);
                },
            }),
        ]);
        return { ...s, ends, tidied };
    };

    it.each<[string, Step<Walk>]>([
        ['a request', walk(1)],
        ['a pause', wait(100)],
    ])(
        'leaves the number it was in at %s, and goes on with the next',
        (_what, step) => {
            const s = loop([step, walk(2)], [walk(3)]);
            fire(s);
            fire(s, 'item.dropped');
            expect(s.tidied).not.toHaveBeenCalled();

            s.motor.finish();

            expect(s.log.at(-1)).toBe('+loop (resumed)');
            expect(s.ends).toEqual([undefined]);
            expect(s.tidied).toHaveBeenCalledOnce();
            expect(s.motor.requests.slice(-2)).toEqual([walk(9), walk(3)]);
            s.motor.finish();
            expect(s.ends).toEqual([undefined, 'done']);
            expect(s.log.at(-1)).toBe('-loop:done');
            expect(s.errors).toEqual([]);
        },
    );

    it('is cut again as well', () => {
        const s = loop([walk(1)], [walk(2)], [walk(3)]);
        fire(s);
        for (let time = 0; time < 2; time++) {
            fire(s, 'item.dropped');
            s.motor.finish();
        }

        expect(s.ends).toEqual([undefined, undefined]);
        expect(s.motor.requests.at(-1)).toEqual(walk(3));
    });

    it('fails if it does not expect it', () => {
        const s = setup([
            behaviour('loop', { priority: 5, resumes: 'choosing' }),
            behaviour('flee', { priority: 9, triggers: ['item.dropped'] }),
        ]);
        fire(s);
        fire(s, 'item.dropped');
        s.motor.finish();

        expect(s.log.at(-1)).toBe('-loop:failed');
        expect(s.errors).toMatchObject([{ id: 'loop' }]);
        expect(s.errors[0]?.error).toBeInstanceOf(CutShort);
        expect(String(s.errors[0]?.error)).toBe('CutShort: It was cut short.');
    });
});

describe('unlessCut', () => {
    it('hands the outcomes on, and lets any other error through', () => {
        const seen: Outcome[] = [];
        const steps = unlessCut(
            (function* (): Generator<Walk, string, Outcome> {
                seen.push(yield walk(1));
                throw new Error('Broken.');
            })(),
        );
        steps.next();

        expect(() => steps.next('failed')).toThrow('Broken.');
        expect(seen).toEqual(['failed']);
    });
});

describe('untilOver', () => {
    it('plays turns until the last, and goes on to the next when one is cut short', () => {
        let turns = 0;
        const steps = untilOver(function* (): Generator<
            Walk,
            boolean,
            Outcome
        > {
            turns++;
            yield walk(turns);
            return turns === 3;
        });

        expect(steps.next().value).toEqual(walk(1));
        expect(steps.next('done').value).toEqual(walk(2));
        expect(steps.throw(new CutShort()).value).toEqual(walk(3));
        expect(steps.next('done').done).toBe(true);
    });
});
