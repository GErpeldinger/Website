import { describe, expect, it, vi } from 'vitest';
import type { Context, Run } from '../../../../assets/game/brain/behaviour';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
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

describe('an activity', () => {
    it('starts on its event, asks the Motor for each step in turn, and ends when the steps do', () => {
        const script = steps(walk(1), walk(2));
        const s = setup([behaviour('walker', { run: script.run })]);

        fire(s);
        expect(s.log).toEqual(['+walker']);
        expect(s.motor.requests).toEqual([walk(1)]);
        expect(s.motor.layers).toEqual(['body']);

        s.motor.finish();
        expect(s.motor.requests).toEqual([walk(1), walk(2)]);
        expect(s.log).toEqual(['+walker']);

        s.motor.finish();
        expect(s.log).toEqual(['+walker', '-walker:done']);
        expect(s.brain.snapshot().body).toBeUndefined();
    });

    it('ignores events it is not triggered by', () => {
        const s = setup([behaviour('walker', { triggers: ['item.dropped'] })]);

        fire(s);

        expect(s.log).toEqual([]);
    });

    it('starts on any of its events, whoever emitted it', () => {
        const s = setup([
            behaviour('walker', { triggers: ['item.freed', 'item.dropped'] }),
        ]);

        s.events.emit('item.dropped', { id: 1, kind: 'block' }, 'director');

        expect(s.log).toEqual(['+walker']);
    });

    it('is not started twice while it runs or waits', () => {
        const s = setup([behaviour('walker')]);

        fire(s);
        fire(s);

        expect(s.log).toEqual(['+walker']);
        expect(s.motor.requests).toHaveLength(1);
        expect(s.brain.snapshot().waiting).toEqual([]);
    });
});

describe('canStart and the context', () => {
    it('keeps a behaviour from starting when it says no', () => {
        const s = setup([behaviour('walker', { canStart: () => false })]);

        fire(s);

        expect(s.log).toEqual([]);
    });

    it('treats a canStart that throws as a no, and reports it', () => {
        const error = new Error('bad');
        const s = setup([
            behaviour('broken', {
                canStart: () => {
                    throw error;
                },
            }),
            behaviour('fine', { priority: 1 }),
        ]);

        fire(s);

        expect(s.errors).toEqual([{ id: 'broken', error }]);
        expect(s.log).toEqual(['+fine']);
    });
});

describe('cooldown', () => {
    it('keeps a behaviour from starting again for its cooldown, from its start', () => {
        const s = setup([
            behaviour('walker', {
                cooldown: 1000,
            }),
        ]);

        fire(s);
        s.advance(600);
        s.motor.finish();
        fire(s);
        expect(s.log).toEqual(['+walker', '-walker:done']);

        s.advance(399);
        fire(s);
        expect(s.log).toHaveLength(2);

        s.advance(1);
        fire(s);
        expect(s.log).toEqual(['+walker', '-walker:done', '+walker']);
    });

    it('lets a behaviour without one start again at once', () => {
        const s = setup([behaviour('walker')]);

        fire(s);
        s.motor.finish();
        fire(s);

        expect(s.log).toEqual(['+walker', '-walker:done', '+walker']);
    });

    it('does not spend a cooldown on a behaviour that could not start', () => {
        let allowed = false;
        const s = setup([
            behaviour('walker', { cooldown: 1000, canStart: () => allowed }),
        ]);

        fire(s);
        allowed = true;
        fire(s);

        expect(s.log).toEqual(['+walker']);
    });
});

describe('variants', () => {
    const variants = (roll: number): Setup =>
        setup(
            [
                behaviour('a', { priority: 5, weight: 1 }),
                behaviour('b', { priority: 5, weight: 3 }),
                behaviour('strong', {
                    priority: 9,
                    triggers: ['item.dropped'],
                }),
                behaviour('weak', { priority: 1 }),
            ],
            { random: () => roll },
        );

    it('picks among the behaviours of equal priority by their weights', () => {
        const first = variants(0.1);
        const second = variants(0.9);
        fire(first);
        fire(second);

        expect(first.log).toEqual(['+a']);
        expect(second.log).toEqual(['+b']);
    });

    it('never starts a lower priority while a higher one could', () => {
        const s = variants(0.99);
        fire(s, 'item.dropped');

        expect(s.log).toEqual(['+strong']);
    });

    it('only considers the behaviours that can start', () => {
        const s = setup([
            behaviour('strong', { priority: 9, canStart: () => false }),
            behaviour('weak', { priority: 1 }),
        ]);

        fire(s);

        expect(s.log).toEqual(['+weak']);
    });

    it('restarts a reflex that its trigger starts again while it runs', () => {
        const s = setup([behaviour('flinch', { kind: 'reflex' })]);

        fire(s);
        fire(s);

        expect(s.log).toEqual(['+flinch', '-flinch:interrupted', '+flinch']);
        expect(s.motor.cancelled).toEqual([walk(1)]);
        expect(s.brain.snapshot().overlays).toEqual(['flinch']);
    });

    it('restarts an activity that says so while it has the body, what it cut short waiting still', () => {
        const s = setup([
            behaviour('rebuild', {
                triggers: ['item.dropped'],
                resumes: true,
                *run(): Run<Walk> {
                    yield walk(1);
                },
            }),
            behaviour('back', {
                priority: 20,
                restarts: true,
                *run(): Run<Walk> {
                    yield walk(2);
                },
            }),
        ]);
        s.events.emit('item.dropped', { id: 1, kind: 'block' });

        fire(s);
        fire(s);

        expect(s.log).toEqual([
            '+rebuild',
            '-rebuild:interrupted',
            '+back',
            '-back:interrupted',
            '+back',
        ]);
        expect(s.motor.cancelled).toEqual([walk(1), walk(2)]);
        expect(s.brain.snapshot()).toMatchObject({
            body: 'back',
            suspended: ['rebuild'],
            waiting: [],
        });
        s.motor.finish();
        expect(s.brain.snapshot()).toMatchObject({
            body: 'rebuild',
            suspended: [],
        });
    });

    it('does not start one that restarts twice while it waits its turn', () => {
        const s = setup([
            behaviour('flee', { priority: 20, triggers: ['item.dropped'] }),
            behaviour('back', { restarts: true }),
        ]);
        s.events.emit('item.dropped', { id: 1, kind: 'block' });

        fire(s);
        fire(s);

        expect(s.log).toEqual(['+flee']);
        expect(s.brain.snapshot().waiting).toEqual(['back']);
    });

    it('starts one behaviour of each kind for one event, an ambient one giving way to the activity', () => {
        const s = setup([
            behaviour('flinch', { kind: 'reflex' }),
            behaviour('chase', { kind: 'activity' }),
            behaviour('ouch', {
                kind: 'line',
                lines: ['hurt'],
                run: saying('hurt', wait(1)),
            }),
            behaviour('smoke', { kind: 'ambient' }),
        ]);

        fire(s);

        expect(s.log).toEqual(['+flinch', '+chase', '+ouch', '"Ouch!"']);
        expect(s.brain.snapshot()).toMatchObject({
            body: 'chase',
            overlays: ['flinch', 'ouch'],
        });
    });
});

describe('priorities among activities', () => {
    it('lets a stronger activity interrupt, stopping the Motor and the generator', () => {
        const script = steps(walk(1), walk(2));
        const s = setup([
            behaviour('rebuild', {
                priority: 5,
                run: script.run,
            }),
            behaviour('flee', { priority: 9, triggers: ['item.dropped'] }),
        ]);

        fire(s);
        fire(s, 'item.dropped');

        expect(s.log).toEqual(['+rebuild', '-rebuild:interrupted', '+flee']);
        expect(s.motor.cancelled).toEqual([walk(1)]);
        expect(script.closed).toHaveBeenCalledTimes(1);
        expect(s.brain.snapshot()).toMatchObject({
            body: 'flee',
            waiting: [],
            suspended: [],
        });
    });

    it('makes an activity of equal or lower priority wait its turn', () => {
        const s = setup([
            behaviour('first', { priority: 5 }),
            behaviour('equal', { priority: 5, triggers: ['item.dropped'] }),
            behaviour('lower', { priority: 1, triggers: ['item.grabbed'] }),
        ]);

        fire(s);
        fire(s, 'item.dropped');
        fire(s, 'item.grabbed');
        expect(s.brain.snapshot()).toMatchObject({
            body: 'first',
            waiting: ['equal', 'lower'],
        });

        s.motor.finish();
        expect(s.log).toEqual(['+first', '-first:done', '+equal']);
        s.motor.finish();
        expect(s.log.at(-1)).toBe('+lower');
        expect(s.brain.snapshot().waiting).toEqual([]);
    });

    it('does not queue an activity that is already waiting', () => {
        const s = setup([
            behaviour('current', { priority: 9 }),
            behaviour('waiter', { priority: 1, triggers: ['item.dropped'] }),
        ]);

        fire(s);
        fire(s, 'item.dropped');
        fire(s, 'item.dropped');

        expect(s.brain.snapshot().waiting).toEqual(['waiter']);
    });
});

describe('ambient behaviours', () => {
    // Fills idle time only: no event starts it.
    const smoke = behaviour('smoke', { kind: 'ambient', triggers: [] });

    it('fill idle time, after the idle delay', () => {
        const s = setup([smoke]);

        s.advance(4999);
        expect(s.log).toEqual([]);
        s.advance(1);

        expect(s.log).toEqual(['+smoke']);
        expect(s.brain.snapshot().body).toBe('smoke');
    });

    it('use the idle delay they are given', () => {
        const s = setup([smoke], { idleDelay: 200 });

        s.advance(199);
        expect(s.log).toEqual([]);
        s.advance(1);
        expect(s.log).toEqual(['+smoke']);
    });

    it('try again later when none can start', () => {
        let allowed = false;
        const s = setup(
            [
                behaviour('smoke', {
                    kind: 'ambient',
                    triggers: [],
                    canStart: () => allowed,
                }),
            ],
            { idleDelay: 100 },
        );

        s.advance(100);
        allowed = true;
        s.advance(99);
        expect(s.log).toEqual([]);
        s.advance(1);

        expect(s.log).toEqual(['+smoke']);
    });

    it('start again after the next idle delay once one ends', () => {
        const s = setup([smoke], { idleDelay: 100 });

        s.advance(100);
        s.motor.finish();
        s.advance(99);
        expect(s.log).toEqual(['+smoke', '-smoke:done']);
        s.advance(1);

        expect(s.log).toEqual(['+smoke', '-smoke:done', '+smoke']);
    });

    it('give way to an activity', () => {
        const s = setup([smoke, behaviour('rebuild', { priority: 1 })]);
        s.advance(5000);

        fire(s);

        expect(s.log).toEqual(['+smoke', '-smoke:interrupted', '+rebuild']);
        expect(s.motor.cancelled).toEqual([walk(1)]);
    });

    it('do not start while an activity runs, and not on an event either', () => {
        const s = setup([
            behaviour('smoke', { kind: 'ambient' }),
            behaviour('rebuild', { priority: 1, triggers: ['item.dropped'] }),
        ]);
        fire(s, 'item.dropped');
        s.advance(60_000);
        fire(s);

        expect(s.log).toEqual(['+rebuild']);
    });

    it('can start on an event when idle', () => {
        const s = setup([behaviour('smoke', { kind: 'ambient' })]);

        fire(s);

        expect(s.log).toEqual(['+smoke']);
    });

    it('do not wait for their turn, but start once the queue is empty', () => {
        const s = setup([behaviour('current', { priority: 5 }), smoke], {
            idleDelay: 100,
        });

        fire(s);
        s.advance(1000);
        expect(s.log).toEqual(['+current']);
        s.motor.finish();
        s.advance(100);

        expect(s.log).toEqual(['+current', '-current:done', '+smoke']);
    });

    it('wait for the activities that are waiting, which hold the body first', () => {
        const s = setup(
            [
                behaviour('current', { priority: 5 }),
                behaviour('waiter', {
                    priority: 1,
                    triggers: ['item.dropped'],
                }),
                smoke,
            ],
            { idleDelay: 100 },
        );

        fire(s);
        fire(s, 'item.dropped');
        s.motor.finish();
        s.advance(1000);

        expect(s.log.filter((entry) => entry.includes('smoke'))).toEqual([]);
    });

    it('forget the idle timer of a stopped Brain', () => {
        const s = setup([smoke], { idleDelay: 100 });

        s.brain.stop();
        s.advance(1000);

        expect(s.log).toEqual([]);
    });
});

describe('reflexes', () => {
    it('overlay the activity without stopping it', () => {
        const s = setup([
            behaviour('rebuild', { priority: 5 }),
            behaviour('flinch', {
                kind: 'reflex',
                priority: 0,
                triggers: ['item.dropped'],
                run: steps(walk(99)).run,
            }),
        ]);

        fire(s);
        fire(s, 'item.dropped');

        expect(s.log).toEqual(['+rebuild', '+flinch']);
        expect(s.motor.requests).toEqual([walk(1), walk(99)]);
        expect(s.motor.layers).toEqual(['body', 'overlay']);
        expect(s.motor.cancelled).toEqual([]);

        s.motor.finish('done', 'overlay');
        expect(s.log).toEqual(['+rebuild', '+flinch', '-flinch:done']);
        expect(s.brain.snapshot()).toMatchObject({
            body: 'rebuild',
            overlays: [],
        });
        s.motor.finish('done', 'body');
        expect(s.log.at(-1)).toBe('-rebuild:done');
    });

    it('run with no activity at all, and do not occupy the body', () => {
        const s = setup([
            behaviour('flinch', { kind: 'reflex' }),
            behaviour('rebuild', { priority: 0, triggers: ['item.dropped'] }),
        ]);

        fire(s);
        fire(s, 'item.dropped');

        expect(s.brain.snapshot()).toMatchObject({
            body: 'rebuild',
            overlays: ['flinch'],
        });
        expect(s.log).toEqual(['+flinch', '+rebuild']);
    });

    it('start again when their trigger fires while they play, and once they ended', () => {
        const s = setup([behaviour('flinch', { kind: 'reflex' })]);

        fire(s);
        fire(s);
        s.motor.finish();
        fire(s);

        expect(s.log).toEqual([
            '+flinch',
            '-flinch:interrupted',
            '+flinch',
            '-flinch:done',
            '+flinch',
        ]);
    });
});

describe('failures', () => {
    it('report a listener of the bus that throws, and carry on', () => {
        const error = new Error('listener');
        const s = setup([behaviour('walker')]);
        s.events.on('behaviour.started', () => {
            throw error;
        });

        fire(s);

        expect(s.errors).toEqual([{ id: 'monkey', error }]);
        expect(s.motor.requests).toEqual([walk(1)]);
    });
});

describe('start, for the director panel', () => {
    it('starts a behaviour on its own, with no trigger, whatever canStart or the cooldown say', () => {
        const canStart = vi.fn(() => false);
        const s = setup([
            behaviour('walker', { canStart, cooldown: 99_999, triggers: [] }),
        ]);

        expect(s.brain.start('walker')).toBe(true);
        expect(canStart).not.toHaveBeenCalled();
        expect(s.log).toEqual(['+walker']);
        s.motor.finish();
        expect(s.brain.start('walker')).toBe(true);
        expect(s.log).toEqual(['+walker', '-walker:done', '+walker']);
    });

    it('gives the behaviour a context with no trigger', () => {
        const seen: Context[] = [];
        const s = setup([
            behaviour('walker', {
                *run(context): Run<Walk> {
                    seen.push(context);
                    yield walk(1);
                },
            }),
        ]);

        s.brain.start('walker');

        expect(seen[0]?.trigger).toBeUndefined();
    });

    it('follows the rules of priority', () => {
        const s = setup([
            behaviour('strong', { priority: 9 }),
            behaviour('weak', { priority: 1 }),
        ]);

        s.brain.start('strong');
        expect(s.brain.start('weak')).toBe(true);

        expect(s.brain.snapshot()).toMatchObject({
            body: 'strong',
            waiting: ['weak'],
        });
    });

    it('says yes for a reflex or a line it started, and no for a reflex already playing', () => {
        const s = setup([
            behaviour('flinch', { kind: 'reflex' }),
            behaviour('ouch', { kind: 'line' }),
        ]);

        expect(s.brain.start('flinch')).toBe(true);
        expect(s.brain.start('ouch')).toBe(true);
        expect(s.brain.start('flinch')).toBe(false);
    });

    it('says no for an unknown id, a behaviour that is already there, and an ambient one that gives way', () => {
        const s = setup([
            behaviour('walker'),
            behaviour('smoke', { kind: 'ambient' }),
        ]);

        expect(s.brain.start('nobody')).toBe(false);
        s.brain.start('walker');
        expect(s.brain.start('walker')).toBe(false);
        expect(s.brain.start('smoke')).toBe(false);
        expect(s.log).toEqual(['+walker']);
    });

    it('starts an ambient behaviour that is stronger than the ambient one that holds the body', () => {
        const s = setup([
            behaviour('smoke', { kind: 'ambient', priority: 0 }),
            behaviour('sneeze', { kind: 'ambient', priority: 5 }),
            behaviour('twin', { kind: 'ambient', priority: 5 }),
        ]);
        s.brain.start('smoke');

        expect(s.brain.start('sneeze')).toBe(true);

        expect(s.log).toEqual(['+smoke', '-smoke:interrupted', '+sneeze']);
        expect(s.brain.start('smoke')).toBe(false);
        expect(s.brain.start('twin')).toBe(false);
        expect(s.log).toEqual(['+smoke', '-smoke:interrupted', '+sneeze']);
    });

    it('does not resume the weaker ambient behaviour it took the turn from', () => {
        const s = setup([
            behaviour('smoke', { kind: 'ambient', priority: 0, resumes: true }),
            behaviour('sneeze', { kind: 'ambient', priority: 5 }),
        ]);
        s.brain.start('smoke');
        s.brain.start('sneeze');

        s.motor.finish();

        expect(s.log.filter((entry) => entry.includes('smoke'))).toEqual([
            '+smoke',
            '-smoke:interrupted',
        ]);
    });

    it('starts an ambient behaviour when the body is free', () => {
        const s = setup([behaviour('smoke', { kind: 'ambient' })]);

        expect(s.brain.start('smoke')).toBe(true);
        expect(s.log).toEqual(['+smoke']);
    });

    it('does nothing once stopped', () => {
        const s = setup([behaviour('walker')]);
        s.brain.stop();

        expect(s.brain.start('walker')).toBe(false);
    });
});

describe('snapshot and busy', () => {
    it('is idle with nothing going on', () => {
        const s = setup([behaviour('walker')]);

        expect(s.brain.busy).toBe(false);
        expect(s.brain.snapshot()).toEqual({
            body: undefined,
            overlays: [],
            suspended: [],
            waiting: [],
        });
    });

    it('is busy while anything runs, waits or plays', () => {
        const s = setup([
            behaviour('current', { priority: 9 }),
            behaviour('waiter', { priority: 1, triggers: ['item.dropped'] }),
            behaviour('flinch', { kind: 'reflex', triggers: ['item.grabbed'] }),
        ]);

        fire(s);
        expect(s.brain.busy).toBe(true);
        s.motor.finish();
        expect(s.brain.busy).toBe(false);

        fire(s, 'item.grabbed');
        expect(s.brain.busy).toBe(true);
        s.motor.finish();
        expect(s.brain.busy).toBe(false);
    });
});

describe('stop', () => {
    it('ends everything, silences the events and the timers, and ignores the Motor', () => {
        const script = steps(walk(1));
        const s = setup([
            behaviour('current', {
                priority: 5,
                resumes: true,
                run: script.run,
            }),
            behaviour('flinch', { kind: 'reflex', triggers: ['item.dropped'] }),
            behaviour('waiter', { priority: 1, triggers: ['item.grabbed'] }),
            behaviour('smoke', { kind: 'ambient', triggers: [] }),
        ]);
        fire(s);
        fire(s, 'item.dropped');
        fire(s, 'item.grabbed');

        s.brain.stop();

        expect(s.log).toEqual([
            '+current',
            '+flinch',
            '-current:stopped',
            '-flinch:stopped',
        ]);
        expect(script.closed).toHaveBeenCalledTimes(1);
        expect(s.motor.cancelled).toEqual([walk(1), walk(1)]);
        expect(s.brain.busy).toBe(false);

        fire(s);
        s.advance(60_000);
        expect(s.log).toHaveLength(4);
    });

    it('also lets go of an interrupted activity it was keeping', () => {
        const script = steps(walk(1));
        const s = setup([
            behaviour('rebuild', {
                priority: 5,
                resumes: true,
                run: script.run,
            }),
            behaviour('flee', { priority: 9, triggers: ['item.dropped'] }),
        ]);
        fire(s);
        fire(s, 'item.dropped');

        s.brain.stop();

        expect(script.closed).toHaveBeenCalledTimes(1);
        expect(s.log).toEqual([
            '+rebuild',
            '-rebuild:interrupted',
            '+flee',
            '-flee:stopped',
        ]);
        expect(s.brain.snapshot().suspended).toEqual([]);
    });

    it('is harmless twice', () => {
        const s = setup([behaviour('walker')]);
        fire(s);

        s.brain.stop();
        s.brain.stop();

        expect(s.log).toEqual(['+walker', '-walker:stopped']);
    });
});

describe('what the rules rest on', () => {
    it('does not start a waiting activity when a reflex ends while another holds the body', () => {
        const s = setup([
            behaviour('current', { priority: 9 }),
            behaviour('waiter', { priority: 1, triggers: ['item.dropped'] }),
            behaviour('flinch', { kind: 'reflex', triggers: ['item.grabbed'] }),
        ]);
        fire(s);
        fire(s, 'item.dropped');
        fire(s, 'item.grabbed');

        s.motor.finish('done', 'overlay');

        expect(s.brain.snapshot()).toMatchObject({
            body: 'current',
            waiting: ['waiter'],
            overlays: [],
        });
    });

    it('does not fill idle time with a behaviour that is not ambient', () => {
        const s = setup(
            [
                behaviour('rebuild', { kind: 'activity', triggers: [] }),
                behaviour('flinch', { kind: 'reflex', triggers: [] }),
            ],
            { idleDelay: 100 },
        );

        s.advance(1000);

        expect(s.log).toEqual([]);
    });

    it('ends an activity whose run cannot even begin, reports it and moves on', () => {
        const error = new Error('no generator');
        const s = setup([
            behaviour('broken', {
                priority: 5,
                run: () => {
                    throw error;
                },
            }),
            behaviour('first', { priority: 9, triggers: ['item.dropped'] }),
            behaviour('next', { priority: 1, triggers: ['item.grabbed'] }),
        ]);
        fire(s, 'item.dropped');
        fire(s, 'item.grabbed');

        fire(s);
        s.motor.finish();

        // `broken` could not begin when `first` ended: `next` takes the body.
        expect(s.errors).toEqual([{ id: 'broken', error }]);
        expect(s.log.filter((entry) => entry.startsWith('+'))).toEqual([
            '+first',
            '+next',
        ]);
    });

    it('lets a reflex fail to begin without touching the body or the queue', () => {
        const error = new Error('no generator');
        const s = setup([
            behaviour('current', { priority: 5 }),
            behaviour('waiter', { priority: 1, triggers: ['item.grabbed'] }),
            behaviour('flinch', {
                kind: 'reflex',
                triggers: ['item.dropped'],
                run: () => {
                    throw error;
                },
            }),
        ]);
        fire(s);
        fire(s, 'item.grabbed');

        fire(s, 'item.dropped');

        expect(s.errors).toEqual([{ id: 'flinch', error }]);
        expect(s.brain.snapshot()).toMatchObject({
            body: 'current',
            waiting: ['waiter'],
        });
        expect(s.log).toEqual(['+current']);
    });

    it('ignores an event that reaches it after it was stopped', () => {
        const events = new EventBus<GameEvents>();
        // This listener is subscribed first, so it runs before the Brain's own.
        events.on('item.freed', () => {
            s.brain.stop();
        });
        const s = setup([behaviour('walker')], { events });

        fire(s);

        expect(s.motor.requests).toEqual([]);
    });

    it('stops listening to the bus', () => {
        const events = new EventBus<GameEvents>();
        const off = vi.fn();
        vi.spyOn(events, 'on').mockImplementation(() => off);
        const s = setup(
            [
                behaviour('walker', {
                    triggers: ['item.freed', 'item.dropped'],
                }),
            ],
            { events },
        );

        s.brain.stop();

        expect(off).toHaveBeenCalledTimes(2);
    });

    it('starts nothing from the idle time of a Brain stopped while it held the body', () => {
        const s = setup(
            [
                behaviour('walker', { priority: 1 }),
                behaviour('smoke', { kind: 'ambient', triggers: [] }),
            ],
            { idleDelay: 100 },
        );
        fire(s);

        s.brain.stop();
        s.advance(10_000);

        expect(s.log).toEqual(['+walker', '-walker:stopped']);
    });
});
