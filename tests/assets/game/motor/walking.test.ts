import { Body } from 'matter-js';
import { describe, expect, it, vi } from 'vitest';
import { retargets } from '../../../../assets/game/motor/walking';
import { MONKEY, STEP } from '../../../../assets/game/physics/world';
import type { MonkeyRequest } from '../../../../assets/game/ports/monkey';
import { floating, pieces, setup, spec } from './motor_fixture';

describe('walking', () => {
    it('goes to the spot, steps all the way, and ends within 10 px of it', () => {
        const { monkey, last, ask, until, frame } = setup();

        const walk = ask({ type: 'walk', x: 600 });
        frame(5);
        expect(last().gait).toBe('walk');
        expect(walk.outcomes).toEqual([]);
        until(() => walk.outcomes.length > 0);

        expect(walk.outcomes).toEqual(['done']);
        expect(Math.abs(monkey.position.x - 600)).toBeLessThanOrEqual(10);
        frame();
        expect(last().gait).toBeUndefined();
        expect(monkey.body.velocity.x).toBeCloseTo(0, 0);
    });

    it('runs his legs when the walk is a run, and walks them when it is not', () => {
        const gait = (request: MonkeyRequest): string | undefined => {
            const { last, ask, frame } = setup();
            ask(request);
            frame(5);
            return last().gait;
        };

        expect(gait({ type: 'walk', x: 800 })).toBe('walk');
        expect(gait({ type: 'walk', x: 800, pace: 'walk' })).toBe('walk');
        expect(gait({ type: 'walk', x: 800, pace: 'run' })).toBe('run');
    });

    it('walks again after a run', () => {
        const { last, ask, frame, carryOut } = setup();
        carryOut({ type: 'walk', x: 500, pace: 'run' });

        ask({ type: 'walk', x: 100 });
        frame(5);

        expect(last().gait).toBe('walk');
    });

    it('walks at 3 px per step, runs at 6.5 and chases at 4.2', () => {
        const pace = (request: MonkeyRequest): (number | undefined)[] => {
            const { monkey, ask } = setup();
            const goTo = vi.spyOn(monkey, 'goTo');
            ask(request);
            return goTo.mock.calls[0] ?? [];
        };

        expect(pace({ type: 'walk', x: 800 })).toEqual([800, 3, undefined]);
        expect(pace({ type: 'walk', x: 800, pace: 'walk' })).toEqual([
            800,
            3,
            undefined,
        ]);
        expect(pace({ type: 'walk', x: 800, pace: 'run' })).toEqual([
            800,
            6.5,
            undefined,
        ]);
        expect(pace({ type: 'walk', x: 800, pace: 'chase' })).toEqual([
            800,
            4.2,
            undefined,
        ]);
    });

    it('walks when the pace is null, as the director’s free JSON may say', () => {
        const { monkey, ask, frame, last } = setup();
        const goTo = vi.spyOn(monkey, 'goTo');

        ask({ type: 'walk', x: 800, pace: null } as unknown as MonkeyRequest);
        frame(5);

        expect(goTo.mock.calls).toEqual([[800, 3, undefined]]);
        expect(last().gait).toBe('walk');
    });

    it('stays between the walls: he cannot go nearer than his half width', () => {
        const left = setup();
        const toLeft = left.carryOut({ type: 'walk', x: -50 });
        expect(toLeft).toEqual(['done']);
        expect(left.monkey.position.x).toBeLessThanOrEqual(30);
        expect(left.monkey.position.x).toBeGreaterThanOrEqual(19);

        const right = setup();
        const toRight = right.carryOut({ type: 'walk', x: 2000 });
        expect(toRight).toEqual(['done']);
        expect(right.monkey.position.x).toBeGreaterThanOrEqual(970);
        expect(right.monkey.position.x).toBeLessThanOrEqual(981);
    });

    it('is there already when the spot is within 10 px', () => {
        const { motor, carryOut } = setup();

        const walk = carryOut({ type: 'walk', x: 305 });

        expect(walk).toEqual(['done']);
        expect(motor.busy).toBe(false);
    });

    it('fails when something he cannot climb stands in the way, and stops there', () => {
        const { monkey, motor, carryOut } = setup({
            specs: [spec(1, 500, 300, { width: 40, height: 800 })],
        });

        const walk = carryOut({ type: 'walk', x: 800 });

        expect(walk).toEqual(['failed']);
        expect(monkey.destination).toBeUndefined();
        expect(monkey.blocked).toBe(false);
        expect(motor.busy).toBe(false);
        expect(monkey.position.x).toBeLessThan(500);
    });

    it('hops a low obstacle on his way', () => {
        const { monkey, carryOut } = setup({
            specs: [spec(1, 500, 680, { width: 40, height: 40 })],
        });

        const walk = carryOut({ type: 'walk', x: 800 });

        expect(walk).toEqual(['done']);
        expect(monkey.position.x).toBeGreaterThan(780);
    });

    it('waits for the visitor to put him down, then goes on', () => {
        const { world, ask, frame, until, monkey } = setup();
        const walk = ask({ type: 'walk', x: 800 });
        frame(3);

        world.grab(MONKEY, { x: 300, y: 665 });
        frame(60);
        expect(walk.outcomes).toEqual([]);
        world.release({ x: 0, y: 0 });
        until(() => walk.outcomes.length > 0);

        expect(walk.outcomes).toEqual(['done']);
        expect(Math.abs(monkey.position.x - 800)).toBeLessThanOrEqual(10);
    });

    it('is cut short where he is, without an outcome', () => {
        const { monkey, last, ask, frame, motor } = setup();
        const walk = ask({ type: 'walk', x: 800 });
        frame(10);

        walk.task.cancel();
        frame(5);

        expect(walk.outcomes).toEqual([]);
        expect(monkey.destination).toBeUndefined();
        expect(monkey.body.velocity.x).toBeCloseTo(0, 0);
        expect(motor.busy).toBe(false);
        expect(last().gait).toBeUndefined();
        expect(monkey.position.x).toBeLessThan(400);
    });

    it('is cut short for good: cancelling twice, or after the end, does nothing', () => {
        const { ask, until, motor } = setup();
        const first = ask({ type: 'walk', x: 800 });
        first.task.cancel();
        const second = ask({ type: 'walk', x: 400 });

        first.task.cancel();
        until(() => second.outcomes.length > 0);
        second.task.cancel();

        expect(first.outcomes).toEqual([]);
        expect(second.outcomes).toEqual(['done']);
        expect(motor.busy).toBe(false);
    });

    it('gives way to the next request, which the old one does not outlive', () => {
        const { monkey, ask, carryOut } = setup();
        const toRight = ask({ type: 'walk', x: 800 });

        const toLeft = carryOut({ type: 'walk', x: 100 });

        expect(toRight.outcomes).toEqual(['failed']);
        expect(toLeft).toEqual(['done']);
        expect(monkey.position.x).toBeLessThan(120);
    });

    it('goes on in the new world when the page is measured again', () => {
        const harness = setup();
        const walk = harness.ask({ type: 'walk', x: 800 });
        harness.frame(20);
        const x = harness.monkey.position.x;

        harness.rebuild();
        harness.frame(2);
        expect(harness.monkey.position.x).toBeGreaterThan(x - 1);
        expect(harness.monkey.position.x).toBeLessThan(x + 10);
        expect(harness.monkey.destination).toBe(800);
        harness.until(() => walk.outcomes.length > 0);

        expect(walk.outcomes).toEqual(['done']);
        expect(Math.abs(harness.monkey.position.x - 800)).toBeLessThanOrEqual(
            10,
        );
    });

    it('does not turn to a new goal for a target that hardly moved, nor lose his count', () => {
        const harness = setup();
        const goTo = vi.spyOn(harness.monkey, 'goTo');

        harness.ask({ type: 'walk', x: 800 });
        harness.frame(30);

        expect(goTo).toHaveBeenCalledTimes(1);
    });
});

describe('walking in zero gravity', () => {
    it('swims to a spot on the way he is asked, at his own height', () => {
        const { monkey, carryOut } = floating(pieces);
        const y = monkey.position.y;

        const walk = carryOut({ type: 'walk', x: 700 });

        expect(walk).toEqual(['done']);
        expect(Math.abs(monkey.position.x - 700)).toBeLessThanOrEqual(10);
        expect(Math.abs(monkey.position.y - y)).toBeLessThan(40);
    });

    it('swims at 0.6 of his pace: 3.9 px per step at a run', () => {
        const harness = floating([spec(1, 600, 300)]);
        Body.setPosition(harness.monkey.body, { x: 100, y: 400 });
        Body.setVelocity(harness.monkey.body, { x: 0, y: 0 });
        const walk = harness.ask({ type: 'walk', x: 900, pace: 'run' });
        const from = harness.monkey.position;

        harness.frame(60);

        expect(walk.outcomes).toEqual([]);
        expect((harness.monkey.position.x - from.x) / 60).toBeCloseTo(3.9, 1);
    });

    it('still stops at a pinned piece when he walks without carrying', () => {
        const harness = floating([
            spec(1, 600, 300),
            spec(3, 470, 350, { width: 40, height: 700 }),
        ]);
        harness.world.restore(3);
        harness.frame(2);

        const walk = harness.carryOut({ type: 'walk', x: 700 }, 3000);

        expect(walk).toEqual(['failed']);
    });
});

describe('retargeting', () => {
    it('is needed for a target that moved by more than 8 px', () => {
        expect(retargets(500, 508)).toBe(false);
        expect(retargets(500, 492)).toBe(false);
        expect(retargets(500, 508.5)).toBe(true);
        expect(retargets(500, 491.5)).toBe(true);
        expect(retargets(500, 500)).toBe(false);
    });
});

describe('standing', () => {
    it('stops walking, and ends once he is upright on his feet', () => {
        const { monkey, ask, frame } = setup();
        ask({ type: 'walk', x: 800 });
        frame(10);

        const stand = ask({ type: 'stand' });
        expect(monkey.destination).toBeUndefined();
        frame(60);

        expect(stand.outcomes).toEqual(['done']);
    });

    it('is done at once when he is already on his feet and straight', () => {
        const { ask } = setup();

        const stand = ask({ type: 'stand' });

        expect(stand.outcomes).toEqual(['done']);
    });

    it('waits until he is straight: within 0.05 rad', () => {
        const { monkey, ask, motor } = setup();
        Body.setAngle(monkey.body, 0.05);
        const stand = ask({ type: 'stand' });
        expect(stand.outcomes).toEqual([]);

        Body.setAngle(monkey.body, 0.0499);
        motor.step(STEP);

        expect(stand.outcomes).toEqual(['done']);
    });

    it('waits until he is straight on the other side too', () => {
        const { monkey, ask, motor } = setup();
        Body.setAngle(monkey.body, -0.3);
        const stand = ask({ type: 'stand' });

        motor.step(STEP);

        expect(stand.outcomes).toEqual([]);
    });

    it('waits until he is on his feet', () => {
        const { monkey, ask, motor } = setup();
        Body.setPosition(monkey.body, { x: 300, y: 300 });
        Body.setVelocity(monkey.body, { x: 0, y: 5 });
        const stand = ask({ type: 'stand' });

        motor.step(STEP);

        expect(stand.outcomes).toEqual([]);
    });

    it('waits until the visitor lets go of him', () => {
        const { world, ask, motor } = setup();
        world.grab(MONKEY, { x: 300, y: 665 });
        const stand = ask({ type: 'stand' });
        motor.step(STEP);
        expect(stand.outcomes).toEqual([]);

        world.release({ x: 0, y: 0 });
        motor.step(STEP);

        expect(stand.outcomes).toEqual(['done']);
    });

    it('can be cut short', () => {
        const { monkey, ask, frame, motor } = setup();
        Body.setAngle(monkey.body, 0.5);
        const stand = ask({ type: 'stand' });

        stand.task.cancel();
        frame(60);

        expect(stand.outcomes).toEqual([]);
        expect(motor.busy).toBe(false);
    });
});
