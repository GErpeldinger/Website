import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { setup } from './motor_fixture';

describe('the loop', () => {
    it('is woken by every request, on either layer', () => {
        const { ask, wake } = setup();

        ask({ type: 'stop' });
        expect(wake).toHaveBeenCalledTimes(1);
        ask({ type: 'mood', mood: 'scared', ms: 100 }, 'overlay');
        expect(wake).toHaveBeenCalledTimes(2);
    });

    it('is needed while a request follows the body frame by frame, and not otherwise', () => {
        const { motor, monkey, ask, until } = setup();
        expect(motor.busy).toBe(false);

        ask({ type: 'go', to: { x: 600 } });
        expect(motor.busy).toBe(true);
        ask({ type: 'pose', pose: 'smoke', ms: 5000 });
        expect(motor.busy).toBe(false);
        ask({ type: 'mood', mood: 'scared', ms: 500 }, 'overlay');
        expect(motor.busy).toBe(false);
        Body.setAngle(monkey.body, 0.5);
        ask({ type: 'stand' });
        expect(motor.busy).toBe(true);
        until(() => !motor.busy);
        expect(motor.busy).toBe(false);
    });
});

describe('facing', () => {
    it('turns the way he goes, and stays so', () => {
        const { last, frame, ask, until, monkey } = setup();

        ask({ type: 'go', to: { x: 100 } });
        frame(2);
        expect(last().facing).toBe('left');
        until(() => monkey.destination === undefined);
        frame();
        expect(last().facing).toBe('left');

        ask({ type: 'go', to: { x: 500 } });
        frame(2);
        expect(last().facing).toBe('right');
    });

    it('is told by a request, which ends at once', () => {
        const { last, ask, frame } = setup();

        const left = ask({ type: 'face', direction: 'left' });
        expect(left.outcomes).toEqual(['done']);
        frame();
        expect(last().facing).toBe('left');

        const right = ask({ type: 'face', direction: 'right' });
        expect(right.outcomes).toEqual(['done']);
        frame();
        expect(last().facing).toBe('right');
    });

    it('keeps the way a request gave him until he walks the other way', () => {
        const { last, ask, frame } = setup();
        ask({ type: 'face', direction: 'left' });

        frame(30);

        expect(last().facing).toBe('left');
    });
});

describe('the way he faces', () => {
    it('is told to the behaviours, whatever sent him that way', () => {
        const harness = setup();
        expect(harness.motor.facing).toBe('right');

        harness.ask({ type: 'face', direction: 'left' });
        expect(harness.motor.facing).toBe('left');

        harness.ask({ type: 'go', to: { x: 800 } });
        harness.frame(2);
        expect(harness.motor.facing).toBe('right');
    });
});

describe('stopping', () => {
    it('halts him at once, and ends at once', () => {
        const { monkey, ask, frame, motor } = setup();
        ask({ type: 'go', to: { x: 800 } });
        frame(10);

        const stop = ask({ type: 'stop' });

        expect(stop.outcomes).toEqual(['done']);
        expect(monkey.destination).toBeUndefined();
        expect(monkey.body.velocity.x).toBeCloseTo(0, 0);
        expect(motor.busy).toBe(false);
    });

    it('also cuts the request that was pending, which is told it failed', () => {
        const { ask } = setup();
        const walk = ask({ type: 'go', to: { x: 800 } });

        ask({ type: 'stop' });

        expect(walk.outcomes).toEqual(['failed']);
    });
});

describe('a pose or a mood', () => {
    it('is set until another is: the request ends at once', () => {
        const { last, ask, frame } = setup();

        const pose = ask({ type: 'pose', pose: 'smoke' });
        const mood = ask({ type: 'mood', mood: 'proud' });
        frame(120);

        expect(pose.outcomes).toEqual(['done']);
        expect(mood.outcomes).toEqual(['done']);
        expect(last().pose).toBe('smoke');
        expect(last().mood).toBe('proud');
    });

    it.each([
        ['pose', { type: 'pose', pose: 'smoke', ms: 1000 }, 'smoke', 'stand'],
        ['mood', { type: 'mood', mood: 'proud', ms: 1000 }, 'proud', 'calm'],
    ] as const)(
        'lasts as long as it is told to, then gives way to the usual, and ends (%s)',
        (kind, request, shown, usual) => {
            const { last, ask, clock, wait } = setup();

            const { outcomes } = ask(request);
            expect(last()[kind]).toBe(shown);
            wait(999);
            expect(outcomes).toEqual([]);
            expect(last()[kind]).toBe(shown);
            // The clock alone gives it back: the loop may sleep.
            clock.tick(1);

            expect(outcomes).toEqual(['done']);
            expect(last()[kind]).toBe(usual);
            expect(clock.next()).toBeUndefined();
        },
    );

    it.each([
        ['pose', { type: 'pose', pose: 'smoke', ms: 1000 }, 'stand'],
        ['mood', { type: 'mood', mood: 'proud', ms: 1000 }, 'calm'],
    ] as const)(
        'is given back to the usual if the request is cut short, and the timer goes (%s)',
        (kind, request, usual) => {
            const { last, ask, clock, wait } = setup();
            const { task, outcomes } = ask(request);

            task.cancel();
            expect(last()[kind]).toBe(usual);
            expect(clock.next()).toBeUndefined();
            wait(1200);

            expect(outcomes).toEqual([]);
        },
    );

    it('cuts the request before it short, leaving the one that took its place alone', () => {
        const { last, ask } = setup();
        const first = ask({ type: 'pose', pose: 'smoke', ms: 1000 });
        ask({ type: 'pose', pose: 'talk' });

        first.task.cancel();

        expect(last().pose).toBe('talk');
        // Answered once, when the second came: cutting it again says nothing more.
        expect(first.outcomes).toEqual(['failed']);
    });
});

describe('a request that comes while another is pending', () => {
    it('replaces it, whatever the two are', () => {
        const { ask, until, monkey } = setup();
        ask({ type: 'go', to: { x: 800 } });

        const mood = ask({ type: 'mood', mood: 'scared', ms: 100 });

        expect(mood.outcomes).toEqual([]);
        expect(monkey.destination).toBeUndefined();
        until(() => mood.outcomes.length > 0);
        expect(mood.outcomes).toEqual(['done']);
    });
});

describe('two body requests in a row', () => {
    it('answer the first as failed when the second comes without a cancel', () => {
        const { ask, until } = setup();
        const first = ask({ type: 'go', to: { x: 800 } });

        const second = ask({ type: 'go', to: { x: 100 } });

        expect(first.outcomes).toEqual(['failed']);
        expect(second.outcomes).toEqual([]);
        until(() => second.outcomes.length > 0);
        expect(second.outcomes).toEqual(['done']);
        expect(first.outcomes).toEqual(['failed']);
    });
});

describe('a request that has ended', () => {
    it('is left alone when it is cut short later, so that the next one goes on', () => {
        const { monkey, ask, until } = setup();
        const first = ask({ type: 'go', to: { x: 400 } });
        until(() => first.outcomes.length > 0);
        const second = ask({ type: 'go', to: { x: 900 } });

        first.task.cancel();

        expect(monkey.destination).toBe(900);
        until(() => second.outcomes.length > 0);
        expect(second.outcomes).toEqual(['done']);
    });
});
