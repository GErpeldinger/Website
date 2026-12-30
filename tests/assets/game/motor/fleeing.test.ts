import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { MONKEY, STEP } from '../../../../assets/game/physics/world';
import type { MonkeyRequest } from '../../../../assets/game/ports/monkey';
import { setup, spec, type Harness } from './motor_fixture';

const FAR = 900;
const run = { type: 'go', to: { x: FAR }, pace: 'run' } as const;
const flight = { ...run, flees: true } as const;

// Something on his way lets him gain a pixel a step, which he takes for progress. How many steps he runs.
const heldUp = (harness: Harness, request: MonkeyRequest = flight): number => {
    const { monkey, world, ask, frame } = harness;
    const { x: from } = monkey.position;
    const { outcomes } = ask(request);
    let steps = 0;
    while (outcomes.length === 0 && steps < 400) {
        frame();
        steps++;
        const { y } = monkey.position;
        Body.setPosition(monkey.body, { x: from + steps, y });
    }
    if (request === flight) {
        expect(outcomes).toEqual(['done']);
        expect(world.bombs()).toEqual([]);
        expect(monkey.destination).toBeUndefined();
        expect(monkey.body.velocity.x).toBeCloseTo(0, 0);
    }
    return steps;
};

// He runs on the spot until he is late, with a bomb still to blow.
const late = (bomb: {
    x: number;
    y: number;
}): ReturnType<Harness['ask']> & {
    harness: Harness;
} => {
    // Wide enough to land on from a blast.
    const bounds = { width: 4000, height: 800, floor: 700 };
    const harness = setup({ bounds });
    const { monkey, world, ask, frame } = harness;
    world.placeBomb(bomb);
    const asked = ask(flight);
    while (!monkey.heldUp) {
        frame();
        const { y } = monkey.position;
        Body.setPosition(monkey.body, { x: 300, y });
    }
    expect(asked.outcomes).toEqual([]);
    return { harness, ...asked };
};

describe('fleeing', () => {
    it.each([
        ['a frame a step', STEP],
        // The world plays 50 ms of each.
        ['ten frames a second', 100],
    ])(
        'is the same run as any other with nothing in his way, at %s',
        (_, ms) => {
            const placesOn = (request: MonkeyRequest): number[] => {
                const { monkey, ask, frame } = setup();
                const { outcomes } = ask(request);
                const xs: number[] = [];
                while (outcomes.length === 0) {
                    frame(1, ms);
                    xs.push(monkey.position.x);
                }
                return xs;
            };

            const fled = placesOn(flight);

            expect(fled).toEqual(placesOn(run));
            expect(fled.at(-1)).toBeGreaterThan(FAR - 11);
        },
    );

    it('ends once he hardly gets anywhere', () => {
        // Without it he goes on for as long as he gains.
        expect(heldUp(setup(), run)).toBe(400);

        // Two thirds of a step behind at each.
        expect(heldUp(setup())).toBeGreaterThan(80);
        expect(heldUp(setup())).toBeLessThan(95);
    });

    it('gives him longer in zero gravity, where he swims', () => {
        const harness = setup();
        harness.world.setZeroGravity(true);

        const steps = heldUp(harness);

        expect(steps).toBeGreaterThan(115);
        expect(steps).toBeLessThan(132);
    });

    it('counts in his own px', () => {
        const bounds = { width: 1000, height: 800, floor: 700, scale: 0.5 };

        const steps = heldUp(setup({ bounds }));

        expect(steps).toBeGreaterThan(148);
        expect(steps).toBeLessThan(164);
    });

    it('goes on as long as another bomb burns', () => {
        const harness = setup();
        harness.world.placeBomb({ x: 20, y: 600 });
        const second = 1400;
        harness.clock.after(second, () => {
            harness.world.placeBomb({ x: 20, y: 600 });
        });

        const ms = heldUp(harness) * STEP;

        // Their fuse is 1500 ms.
        expect(ms).toBeGreaterThan(second + 1500 - 2 * STEP);
        expect(ms).toBeLessThan(second + 1500 + 5 * STEP);
    });

    it('goes all the way from high up on the page', () => {
        // One over the other, he hangs from each and drops.
        const { monkey, frame, carryOut } = setup({
            specs: [spec(1, 300, 120), spec(2, 300, 300), spec(3, 300, 480)],
        });
        monkey.placeAt({ x: 300, y: 60 });
        frame(30);
        expect(monkey.isUp).toBe(true);

        // Near, so that the way down is most of it.
        expect(carryOut({ ...flight, to: { x: 400 } })).toEqual(['done']);

        expect(monkey.isUp).toBe(false);
        expect(monkey.position.x).toBeGreaterThan(389);
    });

    it('leaves him to the blast that throws him, late as he is', () => {
        const { harness, outcomes } = late({ x: 270, y: 600 });
        const { monkey, world, frame, until } = harness;
        while (world.bombs().length > 0) {
            Body.setPosition(monkey.body, { x: 300, y: monkey.position.y });
            frame();
        }

        expect(monkey.body.velocity.x).toBeGreaterThan(15);
        frame(20);
        expect(monkey.body.velocity.x).toBeGreaterThan(10);

        // On his feet again, he runs on.
        until(() => outcomes.length > 0);
        expect(outcomes).toEqual(['done']);
        expect(Math.abs(monkey.position.x - FAR)).toBeLessThan(11);
    });

    it('ends neither in the hand nor while it throws him', () => {
        const { harness, outcomes } = late({ x: 950, y: 100 });
        const { monkey, world, frame, until } = harness;
        world.grab(MONKEY, { ...monkey.position });
        world.drag({ x: 300, y: 300 });
        frame(120);
        expect(world.bombs()).toEqual([]);
        expect(outcomes).toEqual([]);

        // Straight up, slower along than he runs, for longer than it takes to be late.
        world.release({ x: 5, y: -25 });
        frame(80);

        expect(monkey.grounded).toBe(false);
        expect(outcomes).toEqual([]);
        expect(monkey.body.velocity.x).toBeGreaterThan(1);
        until(() => outcomes.length > 0);
        expect(Math.abs(monkey.position.x - FAR)).toBeLessThan(11);
    });
});
