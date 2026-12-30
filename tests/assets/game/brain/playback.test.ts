import { describe, expect, it, vi } from 'vitest';
import type { Behaviour, Run } from '../../../../assets/game/brain/behaviour';
import type { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import { FakeMotor } from '../../../../assets/game/ports/fake_motor';
import type {
    Motor,
    MotorTask,
    Outcome,
} from '../../../../assets/game/ports/motor';
import {
    behaviour,
    fire,
    saying,
    setup,
    steps,
    wait,
    walk,
    type Setup,
    type Walk,
} from './brain_fixture';

// A FakeMotor that keeps its answers, so that one can come late, after its request was cut short.
const lateMotor = (): {
    motor: FakeMotor;
    answers: ((outcome: Outcome) => void)[];
} => {
    const motor = new FakeMotor();
    const answers: ((outcome: Outcome) => void)[] = [];
    const perform = motor.perform.bind(motor);
    motor.perform = (request, done, layer): MotorTask => {
        answers.push(done);
        return perform(request, done, layer);
    };
    return { motor, answers };
};

// A talker whose line makes something happen that interrupts it, while its own generator runs.
const interruptedByItsLine = (
    run: Behaviour<Walk>['run'],
    { resumes = false } = {},
): Setup => {
    const s = setup([
        behaviour('talker', { priority: 5, resumes, lines: ['grab'], run }),
        behaviour('flee', { priority: 9, triggers: ['item.dropped'] }),
    ]);
    s.events.on('line.said', () => {
        fire(s, 'item.dropped');
    });
    fire(s);
    return s;
};

describe('the steps', () => {
    it('gives the generator the outcome of each request', () => {
        const script = steps(walk(1), walk(2));
        const s = setup([behaviour('walker', { run: script.run })]);

        fire(s);
        s.motor.finish('failed');
        s.motor.finish('done');

        expect(script.outcomes).toEqual(['failed', 'done']);
    });

    it('waits on the game clock, not on the Motor', () => {
        const script = steps(wait(500), walk(2));
        const s = setup([behaviour('pauser', { run: script.run })]);

        fire(s);
        expect(s.motor.requests).toEqual([]);
        s.advance(499);
        expect(s.motor.requests).toEqual([]);
        s.advance(1);

        expect(script.outcomes).toEqual(['done']);
        expect(s.motor.requests).toEqual([walk(2)]);
    });

    it('runs steps the Motor finishes at once without losing one', () => {
        const script = steps(walk(1), walk(2), walk(3));
        const s = setup([behaviour('walker', { run: script.run })], {
            motor: new FakeMotor({ instant: true }),
        });

        fire(s);

        expect(s.motor.requests).toEqual([walk(1), walk(2), walk(3)]);
        expect(s.log).toEqual(['+walker', '-walker:done']);
        expect(s.brain.busy).toBe(false);
    });

    it('ends at once when it has no step', () => {
        const s = setup([
            behaviour('empty', {
                *run(): Run<Walk> {},
            }),
        ]);

        fire(s);

        expect(s.log).toEqual(['+empty', '-empty:done']);
    });
});

describe('lines', () => {
    it('only wait: a request for the Motor fails them', () => {
        const s = setup([behaviour('talker', { kind: 'line' })]);

        fire(s);

        expect(s.log).toEqual(['+talker', '-talker:failed']);
        expect(String(s.errors[0]?.error)).toContain('only wait');
        expect(s.motor.requests).toEqual([]);
    });
});

describe('failures', () => {
    it('end a behaviour whose run throws, report it, and free the body', () => {
        const error = new Error('boom');
        const s = setup([
            behaviour('broken', {
                priority: 5,
                *run(): Run<Walk> {
                    yield walk(1);
                    throw error;
                },
            }),
            behaviour('next', { priority: 1, triggers: ['item.dropped'] }),
        ]);

        fire(s);
        fire(s, 'item.dropped');
        s.motor.finish();

        expect(s.errors).toEqual([{ id: 'broken', error }]);
        expect(s.log).toEqual(['+broken', '-broken:failed', '+next']);
    });

    it('end a behaviour whose Motor throws', () => {
        const motor = new FakeMotor();
        const error = new Error('no legs');
        vi.spyOn(motor, 'perform').mockImplementation(() => {
            throw error;
        });
        const s = setup([behaviour('walker')], { motor });

        fire(s);

        expect(s.errors).toEqual([{ id: 'walker', error }]);
        expect(s.log).toEqual(['+walker', '-walker:failed']);
        expect(s.brain.busy).toBe(false);
    });

    // Asks for so many walks, in rounds with a pause in between.
    const asking = (walks: number, rounds = 1): Setup => {
        const s = setup(
            [
                behaviour('restless', {
                    *run(): Run<Walk> {
                        for (let round = 0; round < rounds; round++) {
                            for (let to = 1; to <= walks; to++) {
                                yield walk(to);
                            }
                            yield wait(1);
                        }
                    },
                }),
                behaviour('next', { priority: 5, triggers: ['item.thrown'] }),
            ],
            { motor: new FakeMotor({ instant: true }) },
        );
        fire(s);
        return s;
    };

    it('end a behaviour that asks again and again in the same instant, and free the body', () => {
        const s = asking(101);

        expect(s.motor.requests).toHaveLength(100);
        expect(s.log).toEqual(['+restless', '-restless:failed']);
        expect(s.errors).toEqual([
            {
                id: 'restless',
                error: new Error(
                    '"restless" never stops asking in one instant.',
                ),
            },
        ]);
        fire(s, 'item.thrown');
        expect(s.log.slice(2)).toEqual(['+next', '-next:done']);
    });

    it('let it ask for as many again once time has passed', () => {
        const s = asking(100, 2);
        s.advance(1);
        s.advance(1);

        expect(s.motor.requests).toHaveLength(200);
        expect(s.log).toEqual(['+restless', '-restless:done']);
        expect(s.errors).toEqual([]);
    });

    it('reports a generator that throws while closing', () => {
        const s = setup([
            behaviour('walker', {
                *run(): Run<Walk> {
                    try {
                        yield walk(1);
                    } finally {
                        // eslint-disable-next-line no-unsafe-finally -- a cleanup that fails
                        throw new Error('cleanup');
                    }
                },
            }),
        ]);
        fire(s);

        s.brain.stop();

        expect(s.errors.map(({ id }) => id)).toEqual(['walker']);
    });
});

describe('a listener that reacts while a behaviour runs', () => {
    it('interrupting a generator that is running is deferred until it yields', () => {
        const s = interruptedByItsLine(saying('grab', walk(1)));

        expect(s.errors).toEqual([]);
        expect(s.log).toEqual([
            '+talker',
            '"Put that back."',
            '-talker:interrupted',
            '+flee',
        ]);
        expect(s.motor.requests).toEqual([walk(1)]);
        expect(s.brain.snapshot().body).toBe('flee');
    });

    it('a resumable one interrupted that way asks for its next step when it resumes', () => {
        const s = interruptedByItsLine(saying('grab', walk(1)), {
            resumes: true,
        });
        expect(s.motor.requests).toEqual([walk(1)]);

        s.motor.finish();

        expect(s.log).toContain('+talker (resumed)');
        expect(s.motor.requests).toEqual([walk(1), walk(1)]);
    });

    it('a resumable one interrupted that finishes meanwhile ends for good', () => {
        const s = interruptedByItsLine(saying('grab'), { resumes: true });

        s.motor.finish();

        expect(s.log).toEqual([
            '+talker',
            '"Put that back."',
            '-talker:interrupted',
            '+flee',
            '-flee:done',
        ]);
        expect(s.brain.busy).toBe(false);
    });

    it('closes the generator of one interrupted while it ran, once it yields', () => {
        const cleaned = vi.fn();

        interruptedByItsLine(function* (_, act): Run<Walk> {
            try {
                act.say('grab');
                yield walk(1);
            } finally {
                cleaned();
            }
        });

        expect(cleaned).toHaveBeenCalledTimes(1);
    });
});

describe('a step cut short', () => {
    const interrupting = (): Setup & {
        answers: ((outcome: Outcome) => void)[];
    } => {
        const { motor, answers } = lateMotor();
        const s = setup(
            [
                behaviour('rebuild', {
                    priority: 5,
                    resumes: true,
                    run: steps(walk(1), walk(2), walk(3)).run,
                }),
                behaviour('flee', { priority: 9, triggers: ['item.dropped'] }),
            ],
            { motor },
        );
        return { ...s, answers };
    };

    it('does not hear the Motor of an interrupted activity any more', () => {
        const script = steps(walk(1), walk(2));
        const { motor, answers } = lateMotor();
        const s = setup(
            [
                behaviour('rebuild', { priority: 5, run: script.run }),
                behaviour('flee', { priority: 9, triggers: ['item.dropped'] }),
            ],
            { motor },
        );
        fire(s);
        fire(s, 'item.dropped');

        answers[0]?.('done');

        expect(script.outcomes).toEqual([]);
        expect(s.motor.requests).toEqual([walk(1), walk(1)]);
    });

    it('lets a step go on after a resume, and ignores the answer to the step that was cut', () => {
        const s = interrupting();
        fire(s);
        fire(s, 'item.dropped');
        s.motor.finish();
        expect(s.motor.requests).toEqual([walk(1), walk(1), walk(1)]);

        // The answer to the request that was cut short comes late.
        s.answers[0]?.('done');
        expect(s.motor.requests).toHaveLength(3);
        expect(s.brain.snapshot()).toMatchObject({
            body: 'rebuild',
            suspended: [],
        });

        s.motor.finish();
        s.motor.finish();
        s.motor.finish();
        expect(s.motor.requests).toEqual([
            walk(1),
            walk(1),
            walk(1),
            walk(2),
            walk(3),
        ]);
        expect(s.log.at(-1)).toBe('-rebuild:done');
        expect(s.brain.busy).toBe(false);
    });

    it('ignores the answer of a behaviour that ended or was stopped', () => {
        const s = interrupting();
        fire(s);
        s.brain.stop();
        const log = [...s.log];

        s.answers[0]?.('done');

        expect(s.log).toEqual(log);
        expect(s.motor.requests).toEqual([walk(1)]);
    });

    it('cancels the step in flight, not one that finished at once before it', () => {
        const cancelled: Walk[] = [];
        const motor: Motor<Walk> = {
            perform: (request, done): MotorTask => {
                // The first request is answered inside perform.
                if (request.to === 1) {
                    done('done');
                }
                return {
                    cancel: (): void => {
                        cancelled.push(request);
                    },
                };
            },
        };
        const s = setup(
            [
                behaviour('walker', {
                    priority: 1,
                    run: steps(walk(1), walk(2)).run,
                }),
                behaviour('flee', { priority: 9, triggers: ['item.dropped'] }),
            ],
            { motor: motor as never },
        );
        fire(s);

        fire(s, 'item.dropped');

        expect(cancelled).toEqual([walk(2)]);
    });
});

describe('a listener that takes over what just started', () => {
    it('does not start what a listener of the started event already took over', () => {
        const ran = vi.fn();
        const s = setup([
            behaviour('slow', {
                priority: 1,
                *run(): Run<Walk> {
                    ran();
                    yield walk(1);
                },
            }),
            behaviour('flee', { priority: 9, triggers: ['item.dropped'] }),
        ]);
        let once = true;
        s.events.on('behaviour.started', ({ id }) => {
            if (id === 'slow' && once) {
                once = false;
                fire(s, 'item.dropped');
            }
        });

        fire(s);

        expect(ran).not.toHaveBeenCalled();
        expect(s.motor.requests).toEqual([walk(1)]);
        expect(s.log).toEqual(['+slow', '-slow:interrupted', '+flee']);
    });

    it('resumes from its first step what a listener took over before it began', () => {
        const s = setup([
            behaviour('slow', {
                priority: 1,
                resumes: true,
                run: steps(walk(7)).run,
            }),
            behaviour('flee', { priority: 9, triggers: ['item.dropped'] }),
        ]);
        let once = true;
        s.events.on('behaviour.started', ({ id }) => {
            if (id === 'slow' && once) {
                once = false;
                fire(s, 'item.dropped');
            }
        });

        fire(s);
        s.motor.finish();

        expect(s.motor.requests).toEqual([walk(1), walk(7)]);
        expect(s.log).toEqual([
            '+slow',
            '-slow:interrupted',
            '+flee',
            '-flee:done',
            '+slow (resumed)',
        ]);
    });

    it('does not ask the Motor for a request when a listener took the resumed one over again', () => {
        const s = setup([
            behaviour('rebuild', {
                priority: 5,
                resumes: true,
                run: steps(walk(5)).run,
            }),
            behaviour('flee', { priority: 9, triggers: ['item.dropped'] }),
            behaviour('panic', { priority: 20, triggers: ['item.grabbed'] }),
        ]);
        s.events.on('behaviour.started', ({ id, resumed }) => {
            if (id === 'rebuild' && resumed) {
                fire(s, 'item.grabbed');
            }
        });

        fire(s);
        fire(s, 'item.dropped');
        s.motor.finish();

        expect(s.motor.requests).toEqual([walk(5), walk(1), walk(1)]);
        expect(s.brain.snapshot()).toMatchObject({
            body: 'panic',
            suspended: ['rebuild'],
        });
    });
});

describe('a Motor that starts a stronger behaviour while it starts a request', () => {
    const run = (resumes: boolean): { cancelled: Walk[]; s: Setup } => {
        const cancelled: Walk[] = [];
        const bus: { events?: EventBus<GameEvents> } = {};
        let first = true;
        const motor: Motor<Walk> = {
            perform: (request): MotorTask => {
                if (first) {
                    first = false;
                    bus.events?.emit('item.dropped', { id: 1, kind: 'block' });
                }
                return {
                    cancel: (): void => {
                        cancelled.push(request);
                    },
                };
            },
        };
        const s = setup(
            [
                behaviour('weak', {
                    priority: 1,
                    resumes,
                    run: steps(walk(1)).run,
                }),
                behaviour('strong', {
                    priority: 9,
                    triggers: ['item.dropped'],
                    run: steps(walk(2)).run,
                }),
            ],
            { motor: motor as never },
        );
        bus.events = s.events;
        fire(s);
        return { cancelled, s };
    };

    it.each([false, true])(
        'cancels the request that was cut (resumes: %s)',
        (resumes) => {
            const { cancelled, s } = run(resumes);

            expect(cancelled).toEqual([walk(1)]);
            expect(s.brain.snapshot()).toMatchObject({
                body: 'strong',
                suspended: resumes ? ['weak'] : [],
            });
        },
    );
});

describe('a behaviour that throws while it is cut short', () => {
    // eslint-disable-next-line require-yield
    const failing: Behaviour<Walk>['run'] = function* (_, act): Run<Walk> {
        act.say('grab');
        throw new Error('late');
    };

    it.each([false, true])(
        'says it ended once when it throws (resumes: %s)',
        (resumes) => {
            const s = interruptedByItsLine(failing, { resumes });

            expect(s.log.filter((entry) => entry.includes('talker'))).toEqual([
                '+talker',
                '-talker:interrupted',
            ]);
            expect(s.errors.map(({ id }) => id)).toEqual(['talker']);
            expect(s.brain.snapshot()).toMatchObject({
                body: 'flee',
                suspended: [],
            });
        },
    );

    it('leaves the other interrupted activities alone when a plain one throws', () => {
        const s = setup([
            behaviour('low', { priority: 1, resumes: true }),
            behaviour('talker', {
                priority: 5,
                triggers: ['item.grabbed'],
                lines: ['grab'],
                run: failing,
            }),
            behaviour('flee', { priority: 9, triggers: ['item.dropped'] }),
        ]);
        s.events.on('line.said', () => {
            fire(s, 'item.dropped');
        });
        fire(s);

        fire(s, 'item.grabbed');

        expect(s.brain.snapshot()).toMatchObject({
            body: 'flee',
            suspended: ['low'],
        });
    });
});
