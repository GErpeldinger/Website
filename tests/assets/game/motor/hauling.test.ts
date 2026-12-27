import { Body } from 'matter-js';
import { describe, expect, it, vi } from 'vitest';
import type { MonkeyRequest } from '../../../../assets/game/ports/monkey';
import type { MotorTask, Outcome } from '../../../../assets/game/ports/motor';
import { MONKEY } from '../../../../assets/game/physics/world';
import { pieces, setup, spec, type Harness } from './motor_fixture';

// The board: 300 px wide, home 200 px above the floor, lying on it at `x`, he at `monkeyAt`.
const board = (monkeyAt: number, x = 500, home = 500): Harness => {
    const harness = setup({
        specs: [spec(1, home, 480, { width: 300, height: 100 })],
        monkeyAt,
        loose: [1],
    });
    harness.world.take(1);
    harness.world.carry(1, { x, y: 650 });
    harness.world.letGo(1);
    harness.until(() => harness.world.resting, 600);
    return harness;
};
const strain = (
    over: Partial<Extract<MonkeyRequest, { type: 'strain' }>> = {},
): MonkeyRequest => ({
    type: 'strain',
    piece: 1,
    lifts: 1,
    angle: 0.2,
    ms: 1000,
    ...over,
});
const angleOf = ({ world }: Harness): number => world.piece(1)?.angle ?? NaN;

// Every angle the piece takes while he strains.
const strained = (
    harness: Harness,
    request = strain(),
): { angles: number[]; outcomes: string[] } => {
    const angles: number[] = [];
    const { outcomes } = harness.ask(request);
    harness.until(() => {
        if (harness.world.piece(1)?.taken) {
            angles.push(angleOf(harness));
        }
        return outcomes.length > 0;
    });
    return { angles, outcomes };
};

describe('straining at a piece too heavy for him', () => {
    it.each([
        ['from its left', 200, 1],
        ['from its right', 800, -1],
    ])(
        'lifts the near edge %s, the far corner staying where it is, and gives up',
        (_side, monkeyAt, way) => {
            const harness = board(monkeyAt);
            const start = harness.at(1);
            const corner = { x: start.x + way * 150, y: start.y + 50 };
            const { outcomes } = harness.ask(strain());
            harness.until(() => Math.abs(angleOf(harness)) > 0.19);
            const at = harness.at(1);
            const turn = angleOf(harness);

            expect(Math.sign(turn)).toBe(way);
            expect(at.y).toBeLessThan(start.y - 20);
            // From its centre, turned with it, to that corner.
            const [x, y] = [way * 150, 50];
            expect(at.x + x * Math.cos(turn) - y * Math.sin(turn)).toBeCloseTo(
                corner.x,
                0,
            );
            expect(at.y + x * Math.sin(turn) + y * Math.cos(turn)).toBeCloseTo(
                corner.y,
                0,
            );
            expect(harness.last()).toMatchObject({
                pose: 'strain',
                facing: way === 1 ? 'right' : 'left',
            });

            harness.until(() => outcomes.length > 0);
            expect(outcomes).toEqual(['done']);
            expect(harness.world.piece(1)).toMatchObject({
                taken: false,
                pinned: false,
            });
            expect(harness.at(1).x).toBeCloseTo(start.x, 0);
            expect(harness.last().pose).toBe('stand');
        },
    );

    it('holds it up a while, as far as he was told, for the time he was told', () => {
        const harness = board(320);
        const { angles } = strained(harness, strain({ ms: 500, angle: 0.1 }));

        expect(Math.max(...angles)).toBeCloseTo(0.1, 2);
        expect(angles.filter((angle) => angle > 0.099).length).toBeGreaterThan(
            8,
        );
        expect(angles.length).toBeGreaterThanOrEqual(29);
        expect(angles.length).toBeLessThanOrEqual(32);
    });

    it('lifts it as often as he was told', () => {
        const { angles } = strained(board(320), strain({ lifts: 2 }));
        const tops = angles.filter(
            (angle, i) => angle > 0.19 && (angles[i - 1] ?? 0) <= 0.19,
        );

        expect(tops).toHaveLength(2);
    });

    it('runs to it when told to', () => {
        const harness = board(100);
        const goTo = vi.spyOn(harness.monkey, 'goTo');

        harness.ask(strain({ pace: 'run' }));

        expect(goTo).toHaveBeenCalledWith(
            expect.any(Number),
            6.5,
            expect.any(Number),
        );
    });

    it('faces it even when it is where he stands', () => {
        const harness = board(320);
        harness.ask({ type: 'face', direction: 'left' });

        harness.ask(strain());
        harness.until(() => harness.world.piece(1)?.taken === true);
        harness.frame();

        expect(harness.last().facing).toBe('right');
    });

    it('strains at it from the wall when it fills the page', () => {
        const harness = setup({
            specs: [spec(1, 500, 650, { width: 960, height: 100 })],
            monkeyAt: 60,
            loose: [1],
        });
        const { angles, outcomes } = strained(harness);

        expect(outcomes).toEqual(['done']);
        expect(Math.max(...angles)).toBeCloseTo(0.2, 2);
    });

    it('lets go of it where it is when he is cut short', () => {
        const harness = board(320);
        const { task } = harness.ask(strain());
        harness.until(() => angleOf(harness) > 0.19);
        const at = harness.at(1);

        task.cancel();

        expect(harness.motor.carrying).toEqual([]);
        expect(harness.world.piece(1)?.taken).toBe(false);
        expect(harness.at(1)).toEqual(at);
        expect(harness.monkey.destination).toBeUndefined();
    });

    it('drops it and fails at once when the visitor picks him up', () => {
        const harness = board(320);
        const { outcomes } = harness.ask(strain());
        harness.until(() => angleOf(harness) > 0.19);

        harness.world.grab(MONKEY, harness.monkey.position);
        harness.frame();

        expect(outcomes).toEqual(['failed']);
        expect(harness.motor.carrying).toEqual([]);
        expect(harness.world.piece(1)).toMatchObject({
            taken: false,
            pinned: false,
        });
    });

    it.each<[string, MonkeyRequest]>([
        ['straining at it', strain()],
        ['dragging it', { type: 'drag', piece: 1 }],
    ])('drops it when a blast throws him while %s', (_how, request) => {
        const harness = board(320, 500, 800);
        const { outcomes } = harness.ask(request);
        harness.until(() => harness.motor.carrying.length > 0);
        harness.frame(5);
        const { x } = harness.at(1);

        Body.setVelocity(harness.monkey.body, { x: -12, y: -12 });
        harness.monkey.struck();
        harness.frame(2);

        expect(harness.monkey.tumbling).toBe(true);
        expect(outcomes).toEqual(['failed']);
        expect(harness.motor.carrying).toEqual([]);
        expect(harness.world.piece(1)?.taken).toBe(false);
        expect(Math.abs(harness.at(1).x - x)).toBeLessThan(20);
    });

    it('fails with his hands full, for a piece at home, or once it is not his any more', () => {
        expect(setup({ specs: pieces }).carryOut(strain())).toEqual(['failed']);

        const full = setup({
            specs: [...pieces, spec(3, 800, 680)],
            loose: [1, 3],
        });
        full.carryOut({ type: 'carry', piece: 3 });
        expect(full.carryOut(strain())).toEqual(['failed']);
        expect(full.motor.carrying).toEqual([3]);

        const lost = board(320);
        const { outcomes } = lost.ask(strain());
        lost.until(() => lost.world.piece(1)?.taken === true);
        lost.rebuild();
        lost.until(() => outcomes.length > 0);
        expect(outcomes).toEqual(['failed']);
    });
});

describe('dragging a piece under its home', () => {
    const drag: MonkeyRequest = { type: 'drag', piece: 1, pace: 'walk' };

    it.each([
        ['to the right', 300, 600, 1],
        ['to the left', 700, 400, -1],
    ])(
        'takes the edge on that side and pulls it along the floor %s',
        (_way, x, home, way) => {
            const harness = board(500, x, home);
            const { y } = harness.at(1);
            const { outcomes } = harness.ask(drag);
            harness.until(() => harness.world.piece(1)?.taken === true);
            const grip = harness.monkey.position.x - harness.at(1).x;
            harness.frame(20);

            expect(way * grip).toBeGreaterThan(150);
            expect(harness.last()).toMatchObject({
                pose: 'drag',
                gait: 'walk',
                facing: way === 1 ? 'right' : 'left',
            });
            harness.until(() => outcomes.length > 0);
            expect(outcomes).toEqual(['done']);
            expect(Math.abs(harness.at(1).x - home)).toBeLessThanOrEqual(10);
            expect(harness.at(1).y).toBeCloseTo(y, 0);
            expect(harness.motor.carrying).toEqual([1]);
        },
    );

    it('takes the right edge of one that lies right under its home', () => {
        const harness = board(500);
        harness.world.take(1);
        harness.world.carry(1, { x: 500, y: 650 });
        harness.world.letGo(1);
        const goTo = vi.spyOn(harness.monkey, 'goTo');

        harness.ask(drag);

        expect(goTo.mock.calls[0]?.[0]).toBeGreaterThan(600);
    });

    it('is put home from there, without a step, his arms up', () => {
        const harness = board(500, 300, 600);
        harness.carryOut(drag);
        const stood = harness.monkey.position.x;

        const { outcomes } = harness.ask({ type: 'place', piece: 1 });
        harness.frame(6);

        expect(harness.last().pose).toBe('carry');
        harness.until(() => outcomes.length > 0);
        expect(outcomes).toEqual(['done']);
        expect(Math.abs(harness.monkey.position.x - stood)).toBeLessThan(1);
        expect(harness.world.piece(1)?.pinned).toBe(true);
    });

    // He has pulled it under its home and is heaving it up.
    const heaving = (): Harness & { task: MotorTask; outcomes: Outcome[] } => {
        const harness = board(500, 300, 600);
        harness.carryOut(drag);
        const heave = harness.ask({ type: 'place', piece: 1 });
        harness.frame(8);
        return { ...harness, ...heave };
    };

    it('is dropped where it is, not thrown over his head, when he is cut short heaving it', () => {
        const { task, at, frame, motor, world } = heaving();
        const { x, y } = at(1);
        expect(y).toBeLessThan(640);

        task.cancel();
        expect(at(1)).toEqual({ x, y });
        frame();

        expect(motor.carrying).toEqual([]);
        expect(world.piece(1)?.taken).toBe(false);
        expect(Math.abs(at(1).x - x)).toBeLessThan(5);
    });

    it('is dropped when the visitor picks him up, dragging it or heaving it', () => {
        const dragging = board(500, 300, 600);
        const { outcomes } = dragging.ask(drag);
        dragging.until(() => dragging.at(1).x > 350);
        dragging.world.grab(MONKEY, dragging.monkey.position);
        dragging.frame();
        expect(outcomes).toEqual(['failed']);
        expect(dragging.world.piece(1)?.taken).toBe(false);

        const { world, monkey, motor, frame, outcomes: heave } = heaving();
        world.grab(MONKEY, monkey.position);
        frame();
        expect(motor.carrying).toEqual([]);
        frame(20);
        expect(heave).toEqual(['failed']);
        expect(world.piece(1)?.pinned).toBe(false);
    });

    it('lets go of it where it is when he is cut short, or held up', () => {
        const harness = board(500, 300, 600);
        const { task } = harness.ask(drag);
        harness.until(() => harness.at(1).x > 350);
        task.cancel();

        expect(harness.motor.carrying).toEqual([]);
        expect(harness.world.piece(1)?.taken).toBe(false);

        const held = board(500, 300, 600);
        const { outcomes } = held.ask(drag);
        held.until(() => held.at(1).x > 350);
        vi.spyOn(held.monkey, 'blocked', 'get').mockReturnValue(true);
        held.frame();
        expect(outcomes).toEqual(['failed']);
        expect(held.motor.carrying).toEqual([]);
        expect(held.world.piece(1)?.taken).toBe(false);
    });

    it('lets go of it on the way home too, as he still has it by the edge', () => {
        const harness = board(500, 300, 600);
        harness.carryOut(drag);
        const at = harness.at(1);
        const { task } = harness.ask({ type: 'place', piece: 1 });

        task.cancel();
        harness.frame();

        expect(harness.motor.carrying).toEqual([]);
        expect(harness.at(1).y).toBeCloseTo(at.y, 0);
    });

    it.each<[string, MonkeyRequest]>([
        ['pulls', drag],
        ['strains at', strain()],
    ])(
        'lets go of what he %s when the visitor takes him in hand',
        (_what, request) => {
            const harness = board(500, 300, 600);
            harness.ask(request);
            harness.until(() => harness.motor.carrying.length > 0);

            harness.world.grab(MONKEY, harness.monkey.position);
            harness.frame();

            expect(harness.motor.carrying).toEqual([]);
            expect(harness.world.piece(1)?.taken).toBe(false);
        },
    );

    it('fails with his hands full, or for a piece that is not there or at home', () => {
        const harness = setup({
            specs: [...pieces, spec(3, 800, 680)],
            loose: [1, 3],
        });
        expect(harness.carryOut({ ...drag, piece: 9 })).toEqual(['failed']);
        expect(harness.carryOut({ ...drag, piece: 2 })).toEqual(['failed']);
        harness.carryOut({ type: 'carry', piece: 3 });
        expect(harness.carryOut(drag)).toEqual(['failed']);
        expect(harness.motor.carrying).toEqual([3]);
    });
});
