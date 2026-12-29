import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { setup } from './motor_fixture';

describe('an overlay', () => {
    it('shows a mood or a pose over the body for the time it is told, and ends', () => {
        const { last, ask, wait } = setup();
        ask({ type: 'pose', pose: 'smoke' });

        const talk = ask({ type: 'pose', pose: 'talk', ms: 500 }, 'overlay');
        const scared = ask(
            { type: 'mood', mood: 'scared', ms: 250 },
            'overlay',
        );
        expect(last()).toMatchObject({ pose: 'talk', mood: 'scared' });

        wait(249);
        expect(scared.outcomes).toEqual([]);
        wait(1);
        expect(scared.outcomes).toEqual(['done']);
        expect(last()).toMatchObject({ pose: 'talk', mood: 'calm' });
        expect(talk.outcomes).toEqual([]);

        wait(250);
        expect(talk.outcomes).toEqual(['done']);
        expect(last()).toMatchObject({ pose: 'smoke', mood: 'calm' });
    });

    it('does not take the body from what it does, and does not keep the loop awake', () => {
        const { motor, ask, monkey } = setup();
        ask({ type: 'go', to: { x: 600 } });

        ask({ type: 'mood', mood: 'scared', ms: 500 }, 'overlay');

        expect(monkey.destination).toBe(600);
        expect(motor.busy).toBe(true);
        const idle = setup();
        idle.ask({ type: 'mood', mood: 'scared', ms: 500 }, 'overlay');
        expect(idle.motor.busy).toBe(false);
    });

    it('is refused without a time, since it would never end, or for anything but a pose or a mood', () => {
        const { ask, last, frame } = setup();

        const pose = ask({ type: 'pose', pose: 'talk' }, 'overlay');
        const mood = ask({ type: 'mood', mood: 'scared' }, 'overlay');
        const walk = ask({ type: 'go', to: { x: 600 } }, 'overlay');
        const stop = ask({ type: 'stop' }, 'overlay');
        frame();

        expect(pose.outcomes).toEqual(['failed']);
        expect(mood.outcomes).toEqual(['failed']);
        expect(walk.outcomes).toEqual(['failed']);
        expect(stop.outcomes).toEqual(['failed']);
        expect(last()).toMatchObject({ pose: 'stand', mood: 'calm' });
        // Refused, so nothing was asked of the body.
        expect(() => {
            pose.task.cancel();
        }).not.toThrow();
    });

    it('lets the last of its kind show, and the one before come back when it ends', () => {
        const { last, ask, wait } = setup();

        ask({ type: 'mood', mood: 'scared', ms: 500 }, 'overlay');
        ask({ type: 'mood', mood: 'cross', ms: 250 }, 'overlay');
        ask({ type: 'pose', pose: 'talk', ms: 250 }, 'overlay');
        expect(last()).toMatchObject({ mood: 'cross', pose: 'talk' });

        wait(250);
        expect(last()).toMatchObject({ mood: 'scared', pose: 'stand' });
    });

    it('keeps burnt on top of the moods pushed after it, and gives the others back when it ends', () => {
        const { last, ask, wait } = setup();

        ask({ type: 'mood', mood: 'burnt', ms: 500 }, 'overlay');
        ask({ type: 'mood', mood: 'cross', ms: 1000 }, 'overlay');
        ask({ type: 'mood', mood: 'scared', ms: 750 }, 'overlay');
        expect(last().mood).toBe('burnt');

        wait(500);
        expect(last().mood).toBe('scared');
        wait(250);
        expect(last().mood).toBe('cross');
    });

    it('lets the last of equal rank show: scared over proud', () => {
        const { last, ask, wait } = setup();
        ask({ type: 'mood', mood: 'proud', ms: 500 }, 'overlay');
        ask({ type: 'mood', mood: 'scared', ms: 250 }, 'overlay');
        expect(last().mood).toBe('scared');
        wait(250);
        expect(last().mood).toBe('proud');
    });

    it('wins over the body’s own pose while he tumbles', () => {
        const { monkey, last, frame, ask } = setup();
        Body.setVelocity(monkey.body, { x: 8, y: -14 });
        frame(2);
        expect(last().pose).toBe('tumble');

        ask({ type: 'pose', pose: 'talk', ms: 500 }, 'overlay');

        expect(last().pose).toBe('talk');
    });

    it('is taken off when cut short, and the time it was given goes', () => {
        const { last, ask, clock, frame } = setup();
        const scared = ask(
            { type: 'mood', mood: 'scared', ms: 500 },
            'overlay',
        );

        scared.task.cancel();

        expect(last().mood).toBe('calm');
        frame(60);
        expect(scared.outcomes).toEqual([]);
        expect(clock.next()).toBeUndefined();
    });

    it('leaves another overlay alone when it is cut short after it has ended', () => {
        const { last, ask, wait } = setup();
        const first = ask({ type: 'mood', mood: 'scared', ms: 250 }, 'overlay');
        wait(250);
        ask({ type: 'mood', mood: 'cross', ms: 500 }, 'overlay');

        first.task.cancel();

        expect(last().mood).toBe('cross');
    });
});

describe('looking up', () => {
    const at = { x: 600, y: 40 };

    it('turns his head to a point for its time, over what he does, then as asked last', () => {
        const { last, ask, wait } = setup();
        ask({ type: 'pose', pose: 'smoke' });
        expect(last().watch).toBeUndefined();

        const look = ask({ type: 'watch', at, ms: 500 }, 'overlay');
        expect(last()).toMatchObject({ pose: 'smoke', watch: { at } });
        ask({ type: 'mood', mood: 'scared', ms: 250 }, 'overlay');
        expect(last().watch).toEqual({ at });
        const back = ask({ type: 'watch', ms: 250 }, 'overlay');
        expect(last().watch).toEqual({});

        wait(250);
        expect(back.outcomes).toEqual(['done']);
        expect(last().watch).toEqual({ at });
        wait(250);
        expect(look.outcomes).toEqual(['done']);
        expect(last().watch).toBeUndefined();
    });

    it('is given up with its task', () => {
        const { last, ask } = setup();

        ask({ type: 'watch', at, ms: 500 }, 'overlay').task.cancel();

        expect(last().watch).toBeUndefined();
    });

    it('is no move of his body', () => {
        const { last, ask } = setup();

        expect(ask({ type: 'watch', at, ms: 500 }).outcomes).toEqual([
            'failed',
        ]);
        expect(last().watch).toBeUndefined();
    });

    it('shows while his head is free: not as he walks, nor in a pose that needs it', () => {
        const { last, ask, frame } = setup();
        ask({ type: 'watch', at, ms: 60_000 }, 'overlay');
        for (const pose of ['smoke', 'talk'] as const) {
            ask({ type: 'pose', pose });
            expect(last().watch, pose).toEqual({ at });
        }

        ask({ type: 'pose', pose: 'whistle' });
        expect(last().watch).toBeUndefined();

        ask({ type: 'go', to: { x: 600 } });
        frame(2);
        expect(last().gait).toBe('walk');
        expect(last().watch).toBeUndefined();
    });
});

describe('ducking', () => {
    it('is a fright for its time, over what he does', () => {
        const { last, ask, wait } = setup();
        ask({ type: 'pose', pose: 'smoke' });
        expect(last().ducking).toBe(false);

        const duck = ask({ type: 'duck', ms: 500 }, 'overlay');
        ask({ type: 'mood', mood: 'scared', ms: 100 }, 'overlay');
        expect(last()).toMatchObject({
            pose: 'smoke',
            mood: 'scared',
            ducking: true,
        });

        wait(500);
        expect(duck.outcomes).toEqual(['done']);
        expect(last()).toMatchObject({ mood: 'calm', ducking: false });
    });

    it('does not show while he is busy', () => {
        const { last, ask, frame } = setup();
        ask({ type: 'duck', ms: 60_000 }, 'overlay');
        ask({ type: 'pose', pose: 'whistle' });
        expect(last().ducking).toBe(false);

        ask({ type: 'go', to: { x: 600 } });
        frame(2);
        expect(last().gait).toBe('walk');
        expect(last().ducking).toBe(false);
    });
});
