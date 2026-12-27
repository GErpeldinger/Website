import { describe, expect, it, vi } from 'vitest';
import { STEP } from '../../../../assets/game/physics/world';
import { loosen, place, positionOf, setup, spec } from './world_fixture';

describe('a fresh world', () => {
    it('pins every piece in place and is at rest', () => {
        const { world, advance } = setup();

        advance(30);

        expect(world.placements()).toEqual([]);
        expect(world.resting).toBe(true);
        expect(world.holding).toBe(false);
    });
});

describe('accumulating time', () => {
    it('steps once per 1/60 s, and keeps the remainder', () => {
        const { world } = setup();
        loosen(world, 1);

        world.step(10);
        expect(place(world, 1).dy).toBe(0);
        world.step(10);
        expect(place(world, 1).dy).toBeGreaterThan(0);
    });

    it('runs at most 3 steps for a long frame, and forgets the rest', () => {
        const long = setup();
        loosen(long.world, 1);
        long.world.step(5000);

        const three = setup();
        loosen(three.world, 1);
        three.world.step(50);

        expect(place(long.world, 1).dy).toBeGreaterThan(0);
        expect(place(long.world, 1).dy).toBeLessThan(2);
        expect(place(long.world, 1).dy).toBeCloseTo(place(three.world, 1).dy);

        // The time beyond is not owed: the next frame runs its own step only.
        long.world.step(STEP);
        three.world.step(STEP);
        expect(place(long.world, 1).dy).toBeCloseTo(place(three.world, 1).dy);
    });
});

describe('the bounds', () => {
    it('stops a falling piece on the floor', () => {
        const { world, advance } = setup();
        loosen(world, 1);

        advance(200);

        // Its centre rests half its height above the floor line.
        expect(300 + place(world, 1).dy).toBeCloseTo(680, 0);
        expect(world.resting).toBe(true);
    });

    it('keeps a piece thrown sideways inside both walls', () => {
        const left = setup();
        loosen(left.world, 1, { x: -30, y: 0 });
        left.advance(60);
        expect(500 + place(left.world, 1).dx).toBeGreaterThanOrEqual(48);

        const right = setup();
        loosen(right.world, 1, { x: 30, y: 0 });
        right.advance(60);
        expect(500 + place(right.world, 1).dx).toBeLessThanOrEqual(952);
    });

    it('stops a piece thrown up at the top of the page', () => {
        const { world, advance } = setup();
        loosen(world, 1, { x: 0, y: -32 });

        advance(40);

        expect(300 + place(world, 1).dy).toBeGreaterThanOrEqual(18);
    });

    // What a held piece gives another in a slam: the hand has no speed limit of its own.
    it.each([
        ['floor', 0, 1],
        ['ceiling', 0, -1],
        ['left wall', -1, 0],
        ['right wall', 1, 0],
        ['corner', -1, 1],
    ])('lets no speed carry a piece through the %s', (_where, x, y) => {
        const { world, advance } = setup();
        loosen(world, 1);
        world.take(1);
        world.letGo(1, { x: x * 1500, y: y * 1500 });

        advance(60);

        const at = positionOf(world, 1);
        expect(at.x).toBeGreaterThan(0);
        expect(at.x).toBeLessThan(1000);
        expect(at.y).toBeGreaterThan(0);
        expect(at.y).toBeLessThan(700);
    });

    // The cap alone is not enough: each blow presses the piece further into the floor.
    it('is thick enough for a piece that a held block keeps pounding', () => {
        const { world, advance } = setup({
            specs: [
                spec(1, 500, 300, { width: 400, height: 200 }),
                spec(2, 600, 660, { width: 60, height: 60 }),
            ],
        });
        loosen(world, 2);
        world.grab(1, { x: 500, y: 300 });

        for (const y of [200, 700, 200, 700]) {
            world.drag({ x: 500, y });
            advance(2);
        }
        advance(30);

        const at = positionOf(world, 2);
        expect(at.x).toBeGreaterThan(0);
        expect(at.x).toBeLessThan(1000);
        expect(at.y).toBeLessThan(700);
    });

    it('moves nothing by more than 120 px in a step', () => {
        const moved = (speed: number): number => {
            const { world, advance } = setup();
            loosen(world, 1);
            world.take(1);
            world.letGo(1, { x: speed, y: 0 });
            advance(1);
            return place(world, 1).dx;
        };

        // The air takes a hundredth.
        expect(moved(110)).toBeCloseTo(108.9);
        expect(moved(121)).toBeCloseTo(118.8);
        expect(moved(600)).toBeCloseTo(118.8);
    });
});

describe('zero gravity', () => {
    it('says whether it is on', () => {
        const { world } = setup({ specs: [spec(1, 500, 300)] });
        expect(world.zeroGravity).toBe(false);

        world.setZeroGravity(true);
        expect(world.zeroGravity).toBe(true);

        world.setZeroGravity(false);
        expect(world.zeroGravity).toBe(false);
    });

    it('frees every piece and sets it adrift upwards', () => {
        const { world, advance, events } = setup({
            specs: [spec(1, 500, 300), spec(2, 200, 400)],
            random: () => 1,
        });

        world.setZeroGravity(true);
        advance(1);

        expect(events('gravity.changed')).toEqual([{ zero: true }]);
        expect(events('item.freed')).toEqual([
            { id: 1, kind: 'block', by: 'gravity' },
            { id: 2, kind: 'block', by: 'gravity' },
        ]);
        // random() = 1: 1.5 to the right, 3 up.
        expect(place(world, 1).dx).toBeCloseTo(1.5, 0);
        expect(place(world, 1).dy).toBeCloseTo(-3, 0);
    });

    it('drifts the other way for the other end of the random range', () => {
        const { world, advance } = setup({ random: () => 0 });

        world.setZeroGravity(true);
        advance(1);

        expect(place(world, 1).dx).toBeCloseTo(-1.5, 0);
        expect(place(world, 1).dy).toBeCloseTo(-1, 0);
    });

    it('turns the pieces over slowly', () => {
        const { world, advance } = setup({ random: () => 1 });

        world.setZeroGravity(true);
        advance(1);

        // (1 - 0.5) * 0.05 radians per step.
        expect(place(world, 1).angle).toBeCloseTo(0.025, 2);
    });

    it('only draws its random drift when switched on', () => {
        const random = vi.fn(() => 0.5);
        const { world } = setup({ random });

        world.setZeroGravity(true);
        expect(random).toHaveBeenCalledTimes(3);
        world.setZeroGravity(false);

        expect(random).toHaveBeenCalledTimes(3);
    });

    it('keeps floating, and says nothing when it is already so', () => {
        const { world, advance, events } = setup({ random: () => 1 });
        world.setZeroGravity(true);
        world.setZeroGravity(true);
        advance(400);

        expect(events('gravity.changed')).toHaveLength(1);
        // It drifted up towards the ceiling, the top of the page, and not through it.
        expect(300 + place(world, 1).dy).toBeLessThan(100);
        expect(300 + place(world, 1).dy).toBeGreaterThan(15);
    });

    it('brings the weight back when switched off', () => {
        const { world, advance, events } = setup({ random: () => 0.5 });
        world.setZeroGravity(true);
        advance(20);
        world.setZeroGravity(false);
        advance(300);

        expect(events('gravity.changed')).toEqual([
            { zero: true },
            { zero: false },
        ]);
        expect(300 + place(world, 1).dy).toBeCloseTo(680, 0);
        expect(world.resting).toBe(true);
    });

    it('says nothing when switched off while it was off', () => {
        const { world, log } = setup();

        world.setZeroGravity(false);

        expect(log).toEqual([]);
    });
});

describe('resting', () => {
    it('is false while a piece is held, even a still one', () => {
        const { world, advance } = setup();
        world.grab(1, { x: 500, y: 300 });
        advance(300);

        expect(world.resting).toBe(false);

        world.release({ x: 0, y: 0 });
        expect(world.resting).toBe(false);
        advance(1);
        expect(world.resting).toBe(false);
        advance(300);
        expect(world.resting).toBe(true);
    });

    it('is false while a bomb waits', () => {
        const { world, advance } = setup();
        world.placeBomb({ x: 500, y: 650 });
        advance(45);

        expect(world.resting).toBe(false);
    });

    it('is false during a tornado', () => {
        const { world, advance } = setup();
        world.startTornado(100);
        advance(45);

        expect(world.resting).toBe(false);
    });

    it('is false while the pieces float, and true once they are up against the ceiling', () => {
        const { world, advance } = setup({ random: () => 1 });
        world.setZeroGravity(true);
        advance(45);

        expect(world.resting).toBe(false);

        // Zero gravity is still on, but nothing moves: the loop can sleep.
        advance(900);
        expect(world.resting).toBe(true);
    });

    it('waits for the pieces to fall when the zero gravity ends', () => {
        const { world, advance } = setup({ random: () => 1 });
        world.setZeroGravity(true);
        // Up against the ceiling, as still as a piece can be.
        advance(900);

        world.setZeroGravity(false);

        expect(world.resting).toBe(false);
        advance(400);
        expect(world.resting).toBe(true);
    });

    it('waits for the pieces to fall when the tornado ends', () => {
        const { world, advance, tickClock } = setup({
            specs: [spec(1, 500, 600)],
        });
        world.startTornado(500);
        // Swept up against the ceiling, and held there.
        advance(300);
        expect(world.resting).toBe(false);

        tickClock(200);

        expect(world.resting).toBe(false);
        advance(400);
        expect(world.resting).toBe(true);
    });

    it('waits for the aftermath of a blast, with nothing there to move', () => {
        const { world, tickClock } = setup({ specs: [] });
        world.placeBomb({ x: 500, y: 650 });

        tickClock(1500);

        expect(world.resting).toBe(false);
    });

    it('waits for a run of calm steps after a blast', () => {
        const { world, advance, tickClock } = setup({
            specs: [spec(1, 500, 600)],
        });
        world.placeBomb({ x: 500, y: 650 });
        tickClock(1500);
        advance(5);

        expect(world.resting).toBe(false);

        advance(400);
        expect(world.resting).toBe(true);
    });
});

describe('dispose', () => {
    it('cancels the fuses, ends the tornado and the zero gravity, lets go', () => {
        const { world, events, tickClock, log } = setup();
        world.placeBomb({ x: 500, y: 650 });
        world.startTornado(500);
        world.setZeroGravity(true);
        world.grab(1, { x: 500, y: 300 });
        log.length = 0;

        world.dispose();
        tickClock(6000);

        expect(log.map((entry) => entry.name)).toEqual([
            'item.dropped',
            'bomb.cancelled',
            'tornado.ended',
            'gravity.changed',
        ]);
        expect(events('gravity.changed')).toEqual([{ zero: false }]);
        expect(events('bomb.exploded')).toEqual([]);
        expect(events('bomb.cancelled')).toEqual([{ id: 1 }]);
    });

    it('says nothing when there is nothing to end', () => {
        const { world, log } = setup();

        world.dispose();

        expect(log).toEqual([]);
    });
});
