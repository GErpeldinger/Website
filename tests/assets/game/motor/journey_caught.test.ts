import { describe, expect, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import { MONKEY } from '../../../../assets/game/physics/hand';
import { put, setup, spec, type Harness } from './motor_fixture';

// The visitor holds him there, and lets go at this speed.
const letGo = (at: Point, velocity = { x: 0, y: 0 }): Harness => {
    const harness = setup({
        specs: [
            spec(1, 600, 520, { width: 200 }),
            spec(2, 200, 520, { width: 200 }),
        ],
    });
    const { world, monkey, frame } = harness;
    put(monkey, at);
    frame();
    world.grab(MONKEY, monkey.position);
    world.drag(at);
    frame(2);
    world.release(velocity);
    return harness;
};

describe('let go of near a hold', () => {
    it.each([
        ['under a piece', { x: 200, y: 590 }, 500],
        ['beside it', { x: 340, y: 520 }, 500],
        ['over it', { x: 200, y: 410 }, 500],
    ])('he takes it, and ends up there: %s', (_, at, top) => {
        const { world, monkey, carryOut, heard } = letGo(at);
        expect(world.climb.isNearHold || monkey.hanging).toBe(true);
        expect(heard('monkey.dropped')).toHaveLength(1);
        expect(carryOut({ type: 'go', to: { rest: 'near' } }, 400)).toEqual([
            'done',
        ]);
        expect(monkey.soles.y).toBeCloseTo(top, 0);
        expect(world.seats).not.toEqual([]);
        expect(heard('monkey.hit')).toEqual([]);
    });

    it('he doesn’t in the open, nor out of reach', () => {
        for (const at of [
            { x: 450, y: 300 },
            { x: 200, y: 390 },
            { x: 200, y: 605 },
        ]) {
            expect(letGo(at).world.climb.isNearHold).toBe(false);
        }
    });

    it.each([
        ['slowly', { x: 200, y: 585 }, 12.9, 0],
        ['fast', { x: 200, y: 585 }, 13, 1],
        ['slowly in the open', { x: 450, y: 300 }, 5, 1],
    ])('is thrown or dropped: %s', (_, at, speed, thrown) => {
        const { heard } = letGo(at, { x: speed, y: 0 });
        expect(heard('monkey.thrown')).toHaveLength(thrown);
        expect(heard('monkey.dropped')).toHaveLength(1 - thrown);
    });

    it('takes nothing in the hand, nor in zero gravity', () => {
        const harness = letGo({ x: 200, y: 585 });
        const { world, monkey, frame } = harness;
        world.grab(MONKEY, monkey.position);
        frame(60);
        expect(monkey.hanging).toBe(false);
        world.release({ x: 0, y: 0 });
        world.setZeroGravity(true);
        frame();
        expect(world.climb.isNearHold).toBe(false);
    });

    it('stays on the floor when put down there, a hold beside him, but can go up', () => {
        const { world, monkey, carryOut } = letGo({ x: 340, y: 660 });
        expect(world.climb.isNearHold).toBe(false);
        expect(carryOut({ type: 'go', to: { rest: 'near' } }, 400)).toEqual([
            'done',
        ]);
        expect(monkey.soles.y).toBeCloseTo(500, 0);
    });

    it('takes up again a climb cut in the middle', () => {
        const { ask, world, monkey, until, carryOut } = letGo({
            x: 200,
            y: 600,
        });
        const { task } = ask({ type: 'go', to: { rest: 'near' } });
        until(() => world.climb.shown?.pose === 'pullup', 200);
        task.cancel();
        expect(monkey.hanging).toBe(false);
        expect(carryOut({ type: 'go', to: { rest: 'near' } }, 400)).toEqual([
            'done',
        ]);
        expect(monkey.soles.y).toBeCloseTo(500, 0);
    });
});
