import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { appearanceIn } from '../../../../assets/game/motor/appearance';
import { MONKEY } from '../../../../assets/game/physics/world';
import { carrying, pieces, put, setup, spec } from './motor_fixture';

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
            behind: false,
            cigarette: 'lit',
            ducking: false,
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
        ask({ type: 'go', to: { x: 800 }, pace: 'run' });
        frame(2);
        expect(last().gait).toBe('run');

        Body.setVelocity(monkey.body, { x: 8, y: -14 });
        frame(2);

        expect(last().pose).toBe('tumble');
        expect(last().gait).toBeUndefined();
    });

    it('says when the visitor has him in hand, and then does not step', () => {
        const { world, monkey, last, frame, ask } = setup();
        ask({ type: 'go', to: { x: 800 } });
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

describe('a pose that keeps both his hands busy', () => {
    it.each([
        'light',
        'kick',
        'transform',
        'flick',
        'frame',
        'dust',
        'bow',
        'impatient',
        'swat',
        'whistle',
    ] as const)(
        'does not give up %s for a line’s gesture, and stands again after',
        (pose) => {
            const harness = setup();
            harness.ask({ type: 'pose', pose, ms: 1000 });

            harness.ask({ type: 'pose', pose: 'talk', ms: 800 }, 'overlay');

            expect(harness.last().pose).toBe(pose);
            harness.wait(1000);
            expect(harness.last().pose).toBe('stand');
        },
    );
});

describe('where his hand holds the page', () => {
    it('is told from his middle, turned as he is, and only while he holds it', () => {
        const { world, monkey, last, frame, until } = setup({
            specs: [spec(1, 500, 300)],
        });
        frame();
        expect(last().reach).toBeUndefined();
        put(monkey, { x: 500, y: 324 });
        world.hangFor(60_000);
        until(() => world.hang === 'hanging');
        frame(4);
        const { x, y } = monkey.position;
        for (const [angle, reach] of [
            [0, { x: 500 - x, y: 280 - y }],
            [Math.PI / 2, { x: 280 - y, y: x - 500 }],
            [-Math.PI / 2, { x: y - 280, y: 500 - x }],
        ] as const) {
            Body.setAngle(monkey.body, angle);
            // No time for the physics: he stays as he was put.
            frame(1, 0);
            expect(last().reach?.x).toBeCloseTo(reach.x, 0);
            expect(last().reach?.y).toBeCloseTo(reach.y, 0);
        }
    });
});

describe('seated on the edge of a piece', () => {
    const PERCH = { type: 'pose', pose: 'perch' } as const;

    it('shows it on his feet up there, over a line’s gesture', () => {
        const { motor, monkey, last, frame, ask } = setup({
            specs: [spec(1, 500, 300)],
        });
        put(monkey, { x: 500, y: 244 });
        frame(20);
        expect(motor.perched).toBe(false);
        ask(PERCH);
        expect(motor.perched).toBe(true);
        expect(last().pose).toBe('perch');
        ask({ type: 'pose', pose: 'talk', ms: 500 }, 'overlay');
        expect(last().pose).toBe('perch');
    });

    it('says how far under his soles it is drawn, seated or on his feet', () => {
        const { monkey, last, frame, ask } = setup({
            specs: [spec(1, 500, 300, { ink: { top: -8, bottom: 20 } })],
        });
        put(monkey, { x: 500, y: 244 });
        frame(20);
        expect(last().sink).toBeCloseTo(12, 0);
        ask(PERCH);
        expect(last().sink).toBeCloseTo(12, 0);
        ask({ type: 'go', to: { x: 200 } });
        frame(400);
        expect(monkey.onFloor).toBe(true);
        expect(last().sink).toBeUndefined();
    });

    it('has him follow what crosses the sky, and duck under it', () => {
        const { monkey, last, frame, ask } = setup({
            specs: [spec(1, 500, 300)],
        });
        put(monkey, { x: 500, y: 244 });
        frame(20);
        ask(PERCH);
        const at = { x: 700, y: 100 };

        ask({ type: 'watch', at, ms: 500 }, 'overlay');

        expect(last()).toMatchObject({ pose: 'perch', watch: { at } });
        ask({ type: 'duck', ms: 500 }, 'overlay');
        expect(last()).toMatchObject({ pose: 'perch', ducking: true });
    });

    it('is standing in the hand, in the air and on the floor, whatever he was asked', () => {
        const { world, monkey, last, frame, until, ask } = setup({
            specs: [spec(1, 500, 300)],
        });
        put(monkey, { x: 500, y: 244 });
        frame(20);
        ask(PERCH);

        world.grab(MONKEY, monkey.position);
        frame();
        expect(last().pose).toBe('stand');
        world.drag({ x: 500, y: 225 });
        frame(30);
        expect(last().pose).toBe('stand');
        world.release({ x: 0, y: 0 });
        until(() => last().pose === 'perch', 120);
        expect(last().pose).toBe('perch');

        put(monkey, { x: 700, y: 300 });
        frame(4);
        expect(last().pose).toBe('stand');
        until(() => last().pose === 'tumble', 60);
        expect(last().pose).toBe('tumble');
        until(() => monkey.onFloor && last().pose !== 'tumble');
        frame(5);
        expect(last().pose).toBe('stand');
    });
});

describe('how far under his body he is drawn', () => {
    type Situation = Parameters<typeof appearanceIn>[0];
    const body: Situation['body'] = {
        flying: false,
        hanging: false,
        grounded: true,
        onFloor: false,
        tumbling: false,
        heading: 0,
        away: false,
        position: { x: 300, y: 400 },
        angle: 0,
        scale: 1,
    };
    const situation: Situation = {
        stance: { pose: 'stand', mood: 'calm', facing: 'right', pace: 'walk' },
        overlay: {},
        body,
        outing: { limbs: undefined, pose: undefined, walking: false },
        held: false,
        carrying: false,
        cigarette: 'lit',
        hold: undefined,
        climbing: undefined,
        sink: () => 12,
    };

    it('is as what he stands on up there, in every other case not at all', () => {
        expect(appearanceIn(situation).sink).toBe(12);
        for (const over of [
            { held: true },
            { carrying: true },
            { body: { ...body, hanging: true } },
            { body: { ...body, tumbling: true } },
            { body: { ...body, away: true } },
            { body: { ...body, flying: true } },
            { body: { ...body, onFloor: true } },
        ]) {
            expect(appearanceIn({ ...situation, ...over }).sink).toBe(
                undefined,
            );
        }
    });

    it('is as his move says when he climbs, and his hands stay on their hold', () => {
        const at = { x: 310, y: 350 };
        const { sink, limbs } = appearanceIn({
            ...situation,
            climbing: {
                pose: 'climb',
                posture: { sink: 5, hands: [at, at], feet: [at, at] },
            } as unknown as NonNullable<Situation['climbing']>,
        });
        expect(sink).toBe(5);
        expect(limbs?.hands[0]).toEqual({ x: 10, y: -55 });
        expect(limbs?.feet[1]).toEqual({ x: 10, y: -55 });
    });

    it('is all in his own px: what holds him on the page, and his move', () => {
        const at = { x: 160, y: 175 };
        const big = {
            ...situation,
            body: { ...body, scale: 2 },
            hold: { x: 340, y: 300 },
        };
        expect(appearanceIn(big).reach).toEqual({ x: 20, y: -50 });
        const { limbs } = appearanceIn({
            ...big,
            climbing: {
                pose: 'climb',
                posture: { sink: 5, hands: [at, at], feet: [at, at] },
            } as unknown as NonNullable<Situation['climbing']>,
        });
        expect(limbs?.hands[0]).toEqual({ x: 10, y: -30 });
    });
});
