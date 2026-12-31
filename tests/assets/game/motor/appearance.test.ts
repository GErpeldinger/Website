import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import type { Appearance } from '../../../../assets/game/look/look';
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
    it('is told from his middle, turned as he is, and only while the visitor pulls him from it', () => {
        const { world, monkey, last, frame, until } = setup({
            specs: [spec(1, 500, 300)],
        });
        frame();
        expect(last().reach).toBeUndefined();
        put(monkey, { x: 500, y: 324 });
        world.hangFor(60_000);
        until(() => world.hang === 'hanging');
        frame(4);
        // By himself, he has both hands on it: the pose says where.
        expect(last()).toMatchObject({ pose: 'hang', held: false });
        expect(last().reach).toBeUndefined();
        const { x, y } = monkey.position;
        world.grab(MONKEY, { x, y });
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
    outing: {
        cut: undefined,
        limbs: undefined,
        pose: undefined,
        walking: false,
    },
    held: false,
    carrying: false,
    grasped: [],
    cigarette: 'lit',
    dropped: undefined,
    hold: undefined,
    climbing: undefined,
    sink: () => 12,
};

it('is cut by what is in front of him in the garden', () => {
    expect(appearanceIn(situation).cut).toBeUndefined();
    const cut = [[{ x: 0, y: 0 }]];
    const outing = { ...situation.outing, cut };
    expect(appearanceIn({ ...situation, outing }).cut).toBe(cut);
});

describe('how far under his body he is drawn', () => {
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
            held: true,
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

describe('what his hands are on', () => {
    const piece: Situation['grasped'][number]['piece'] = {
        position: { x: 310, y: 350 },
        angle: 0,
        home: { x: 0, y: 0 },
        width: 40,
        height: 60,
        uprightWidth: 40,
        uprightHeight: 60,
        ink: undefined,
        pinned: false,
        taken: true,
        held: false,
    };
    const onFloor = { ...body, onFloor: true };
    const loads = (over: Partial<Situation>): Appearance['loads'] =>
        appearanceIn({ ...situation, body: onFloor, ...over }).loads;
    const holds = [{ id: 1, piece, how: 'holds' }] as const;

    it('is told from his middle, in his own px, turned as he is', () => {
        expect(loads({ grasped: holds })).toEqual([
            { x: 10, y: -50, width: 40, height: 60, angle: 0, how: 'holds' },
        ]);
        expect(
            loads({ grasped: holds, body: { ...onFloor, scale: 2 } }),
        ).toEqual([
            { x: 5, y: -25, width: 20, height: 30, angle: 0, how: 'holds' },
        ]);
        const [load] =
            loads({
                grasped: [
                    { id: 1, piece: { ...piece, angle: 1 }, how: 'moves' },
                ],
                body: { ...onFloor, angle: Math.PI / 2 },
            }) ?? [];
        expect(load).toEqual({
            x: expect.closeTo(-50) as number,
            y: expect.closeTo(-10) as number,
            width: 40,
            height: 60,
            angle: 1 - Math.PI / 2,
            how: 'moves',
        });
    });

    it('is not told as he flies: that pose turns him over', () => {
        expect(
            loads({ grasped: holds, body: { ...onFloor, flying: true } }),
        ).toBeUndefined();
        expect(
            loads({
                dropped: { x: 320, y: 420 },
                cigarette: 'lying',
                body: { ...onFloor, flying: true },
            }),
        ).toBeUndefined();
    });

    it('is the ink of a letter, not its box', () => {
        const inked = {
            ...piece,
            ink: { top: -10, bottom: 20, left: -18, right: 8 },
        };
        expect(
            loads({ grasped: [{ id: 1, piece: inked, how: 'holds' }] }),
        ).toEqual([
            { x: 5, y: -45, width: 26, height: 30, angle: 0, how: 'holds' },
        ]);

        // On its side, clockwise: what was under its middle is on the left of it.
        const [turnedOver] =
            loads({
                grasped: [
                    {
                        id: 1,
                        piece: { ...inked, angle: Math.PI / 2 },
                        how: 'holds',
                    },
                ],
            }) ?? [];
        expect(turnedOver?.x).toBeCloseTo(5);
        expect(turnedOver?.y).toBeCloseTo(-55);

        // The sides of a text of several lines are not measured.
        expect(
            loads({
                grasped: [
                    {
                        id: 1,
                        piece: { ...piece, ink: { top: -10, bottom: 20 } },
                        how: 'holds',
                    },
                ],
            }),
        ).toEqual([
            { x: 10, y: -45, width: 40, height: 30, angle: 0, how: 'holds' },
        ]);
    });

    it('is as far above him when he is drawn lower than his body', () => {
        expect(
            appearanceIn({ ...situation, grasped: holds }).loads?.[0]?.y,
        ).toBe(-62);
    });

    // As far as the Look brings him down on an edge or behind his cards.
    it.each([
        ['perch', 11],
        ['play', 14],
        ['stand', 0],
    ] as const)(
        'is as far above him as he is brought down to "%s"',
        (pose, down) => {
            const stance = { ...situation.stance, pose };
            const dropped = { x: 310, y: 430 };

            expect(
                appearanceIn({ ...situation, stance, grasped: holds })
                    .loads?.[0]?.y,
            ).toBe(-62 - down);
            const near = appearanceIn({ ...situation, stance, dropped });
            expect(near.loads?.[0]?.y).toBe(
                pose === 'play' ? undefined : 18 - down,
            );
        },
    );

    it('says how long ago he let it go', () => {
        const sent = { id: 1, piece, how: 'sends', gone: 0.5 } as const;

        expect(loads({ grasped: [sent] })?.[0]).toMatchObject({ gone: 0.5 });
        expect(loads({ grasped: holds })?.[0]).not.toHaveProperty('gone');
        // The pose that sends it has the gesture in it.
        const kick = { ...situation.stance, pose: 'kick' } as const;
        expect(loads({ grasped: [sent], stance: kick })).toBeUndefined();
        expect(
            loads({ grasped: [{ ...sent, how: 'takes' }], stance: kick }),
        ).toBeUndefined();
        expect(loads({ grasped: holds, stance: kick })).toHaveLength(1);
        expect(
            loads({ grasped: [{ ...sent, how: 'moves' }], stance: kick }),
        ).toHaveLength(1);
    });

    it('is the page and nothing else as he hangs or climbs', () => {
        expect(
            loads({ grasped: holds, body: { ...onFloor, hanging: true } }),
        ).toBeUndefined();
        const at = { x: 310, y: 350 };
        expect(
            loads({
                grasped: holds,
                climbing: {
                    pose: 'climb',
                    posture: { sink: 5, hands: [at, at], feet: [at, at] },
                } as unknown as NonNullable<Situation['climbing']>,
            }),
        ).toBeUndefined();
    });

    it('is his cigarette once it is near enough to be picked up', () => {
        const dropped = { x: 333, y: 430 };

        expect(loads({ dropped })).toEqual([
            { x: 33, y: 30, width: 0, height: 0, angle: 0, how: 'takes' },
        ]);
        expect(loads({ dropped: { x: 267, y: 430 } })).toHaveLength(1);
        expect(loads({ dropped: { x: 334, y: 430 } })).toBeUndefined();
        expect(loads({ dropped: { x: 266, y: 430 } })).toBeUndefined();
        expect(appearanceIn({ ...situation, dropped }).loads?.[0]?.y).toBe(18);
        // He does not hold out a hand to it as he flies over it, nor from the hologram's garden.
        for (const over of [{ tumbling: true }, { away: true }]) {
            expect(
                loads({ dropped, body: { ...onFloor, ...over } }),
            ).toBeUndefined();
        }
        // He has his hands full, or his pose is over everything.
        expect(loads({ dropped, grasped: holds })).toHaveLength(1);
        expect(loads({ dropped, grasped: holds })?.[0]?.how).toBe('holds');
        expect(
            loads({
                dropped,
                stance: { ...situation.stance, pose: 'dust' },
            }),
        ).toBeUndefined();
    });
});
