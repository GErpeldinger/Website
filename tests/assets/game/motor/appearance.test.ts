import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { MONKEY } from '../../../../assets/game/physics/world';
import { carrying, pieces, setup } from './motor_fixture';

describe('what he looks like', () => {
    it('stands calm, facing right, on his feet', () => {
        const { motor, last, frame } = setup();

        frame();

        expect(motor.busy).toBe(false);
        expect(last()).toEqual({
            pose: 'stand',
            mood: 'calm',
            facing: 'right',
            gait: undefined,
            held: false,
            cigarette: 'lit',
        });
    });

    it('is told after each frame, and after each request that changes it', () => {
        const { shown, frame, ask } = setup();

        frame();
        const afterFrame = shown.length;
        expect(afterFrame).toBeGreaterThan(0);
        frame();
        expect(shown.length).toBeGreaterThan(afterFrame);

        ask({ type: 'pose', pose: 'smoke' });
        expect(shown.at(-1)?.pose).toBe('smoke');
    });

    it('tumbles when he is sent flying, over what he was doing, and stands again after', () => {
        const { monkey, last, frame, until, ask } = setup();
        ask({ type: 'pose', pose: 'smoke' });

        Body.setVelocity(monkey.body, { x: 8, y: -14 });
        frame(2);
        expect(last().pose).toBe('tumble');

        until(() => last().pose !== 'tumble');
        expect(last().pose).toBe('smoke');
    });

    it('does not step a gait while he tumbles in the middle of a run', () => {
        const { monkey, last, frame, ask } = setup();
        ask({ type: 'walk', x: 800, pace: 'run' });
        frame(2);
        expect(last().gait).toBe('run');

        Body.setVelocity(monkey.body, { x: 8, y: -14 });
        frame(2);

        expect(last().pose).toBe('tumble');
        expect(last().gait).toBeUndefined();
    });

    it('says when the visitor has him in hand, and then does not step', () => {
        const { world, monkey, last, frame, ask } = setup();
        ask({ type: 'walk', x: 800 });
        frame(2);
        expect(last().gait).toBe('walk');

        world.grab(MONKEY, { x: 300, y: 665 });
        frame();

        expect(last().held).toBe(true);
        expect(last().gait).toBeUndefined();
        expect(monkey.destination).toBe(800);

        world.release({ x: 0, y: 0 });
        frame();
        expect(last().held).toBe(false);
        expect(last().gait).toBe('walk');
    });
});

describe('what he looks like as he carries or flies', () => {
    it('keeps his arms up when a line would make him gesture, unless both hands are busy', () => {
        const harness = carrying();

        harness.ask({ type: 'pose', pose: 'talk', ms: 500 }, 'overlay');
        expect(harness.last().pose).toBe('carry');

        harness.ask({ type: 'pose', pose: 'light' });
        expect(harness.last().pose).toBe('light');
    });

    it('is shown tumbling with it when he is sent flying', () => {
        const harness = carrying();

        Body.setVelocity(harness.monkey.body, { x: 8, y: -14 });
        harness.frame(2);

        expect(harness.motor.carrying).toEqual([1]);
        expect(harness.last().pose).toBe('tumble');
    });

    it('runs his legs while he carries at a run', () => {
        const harness = setup({ specs: pieces, loose: [1] });

        harness.ask({ type: 'carry', piece: 1, pace: 'run' });
        harness.frame(3);

        expect(harness.last().gait).toBe('run');
    });
});

describe('kicking', () => {
    it('is a pose a line’s gesture does not cover', () => {
        const harness = setup();
        harness.ask({ type: 'pose', pose: 'kick', ms: 180 });

        harness.ask({ type: 'pose', pose: 'talk', ms: 800 }, 'overlay');

        expect(harness.last().pose).toBe('kick');
    });
});

describe('turning into super-monkey', () => {
    it('is a pose a line’s gesture does not cover', () => {
        const harness = setup();
        harness.ask({ type: 'pose', pose: 'transform', ms: 1600 });

        harness.ask({ type: 'pose', pose: 'talk', ms: 800 }, 'overlay');

        expect(harness.last().pose).toBe('transform');
        harness.wait(1600);
        expect(harness.last().pose).toBe('stand');
    });
});

describe('the poses of the end of a rebuild', () => {
    it.each(['flick', 'frame', 'dust', 'bow', 'impatient'] as const)(
        'does not give up %s for a line’s gesture',
        (pose) => {
            const harness = setup();
            harness.ask({ type: 'pose', pose, ms: 1000 });

            harness.ask({ type: 'pose', pose: 'talk', ms: 800 }, 'overlay');

            expect(harness.last().pose).toBe(pose);
        },
    );
});
