import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import type { MonkeyRequest } from '../../../../assets/game/ports/monkey';
import {
    lay,
    setup,
    solid,
    spec,
    type Harness,
    TWICE,
    twice,
} from './motor_fixture';

const specs = [450, 650, 850].map((x, index) => spec(index + 1, x, 300));
const kick: Extract<MonkeyRequest, { type: 'kick' }> = {
    type: 'kick',
    pieces: [1, 2, 3],
    path: 'arc',
    pace: 'run',
};
// Where each lies on the floor, away from home.
const scene = (mostFlying?: number, xs = [450, 650, 850]): Harness => {
    const harness = setup({ specs, loose: [1, 2, 3], mostFlying });
    for (const [index, x] of xs.entries()) {
        lay(harness.world, index + 1, { x, y: 680 });
    }
    return harness;
};

describe('kicking pieces home', () => {
    it('sends each as his side meets its own, without stopping', () => {
        const harness = scene();
        harness.ask(kick);
        const left: number[] = [];
        const kicked = new Set<number>();
        const speeds: number[] = [];
        harness.until(() => {
            for (const id of harness.world.flying) {
                if (!kicked.has(id)) {
                    kicked.add(id);
                    left.push(
                        (specs[id - 1]?.x ?? 0) - harness.monkey.position.x,
                    );
                }
            }
            speeds.push(harness.monkey.body.velocity.x);
            return kicked.size === 3;
        });

        expect([...kicked]).toEqual([1, 2, 3]);
        for (const gap of left) {
            // Half of the piece's 100 px and half of his own width, less a step.
            expect(gap).toBeGreaterThan(55);
            expect(gap).toBeLessThanOrEqual(75);
        }
        expect(Math.min(...speeds.slice(2, -1))).toBeGreaterThan(3);
    });

    it('swings his leg for 180 ms each time, and ends with the last swing', () => {
        const harness = scene();
        const { outcomes } = harness.ask(kick);
        harness.until(() => harness.last().pose === 'kick');
        expect(harness.world.flying).toEqual([1]);
        harness.frame(9);
        expect(harness.last().pose).toBe('kick');
        harness.frame(3);
        expect(harness.last().pose).toBe('stand');
        expect(harness.last().gait).toBe('run');

        harness.until(() => harness.world.flying.includes(3));
        harness.frame(9);
        expect(outcomes).toEqual([]);
        expect(harness.monkey.destination).toBeUndefined();
        harness.frame(3);

        expect(outcomes).toEqual(['done']);
        expect(harness.last().pose).toBe('stand');
    });

    it('swings it again for one that lies against the last, once it is down', () => {
        const harness = scene(undefined, [450, 455, 460]);
        // The frames of each swing, and of what comes before it.
        const runs: [string, number][] = [];
        const { outcomes } = harness.ask(kick);
        harness.until(() => {
            const { pose } = harness.last();
            const run = runs.at(-1);
            if (run?.[0] === pose) {
                run[1]++;
            } else {
                runs.push([pose, 1]);
            }
            return outcomes.length > 0;
        });

        const swings = runs.filter(([pose]) => pose === 'kick');
        expect(swings).toHaveLength(3);
        for (const [, frames] of swings) {
            expect(frames).toBeGreaterThanOrEqual(11);
        }
        expect(outcomes).toEqual(['done']);
        expect(harness.world.loose()).toEqual([]);
    });

    it.each([
        ['left', 420, 'right'],
        ['left', 450, 'right'],
        ['right', 480, 'left'],
    ] as const)(
        'turns to the one at his feet, looking %s from %d',
        (direction, monkeyAt, facing) => {
            const harness = scene();
            Body.setPosition(harness.monkey.body, { x: monkeyAt, y: 665 });
            harness.ask({ type: 'face', direction });

            harness.ask({ ...kick, pieces: [1] });

            expect(harness.last()).toMatchObject({ pose: 'kick', facing });
        },
    );

    it('puts his leg down when the swing is over, not a step later', () => {
        const harness = scene();
        harness.ask({ ...kick, pieces: [1] });
        harness.until(() => harness.last().pose === 'kick');

        harness.frame(2, 90);

        expect(harness.last().pose).toBe('stand');
    });

    it('leaves the rest where it lies once the air is full', () => {
        const harness = scene(1);

        expect(harness.carryOut({ ...kick, pieces: [1, 2] })).toEqual(['done']);

        expect(harness.world.piece(2)).toMatchObject({
            pinned: false,
            taken: false,
        });
    });

    it.each<[string, Partial<typeof kick>]>([
        ['kicks', {}],
        ['rolls', { pieces: [1], path: 'roll' }],
    ])('%s nothing once nothing weighs', (_what, over) => {
        const harness = scene();
        const { outcomes } = harness.ask({ ...kick, ...over });
        harness.world.setZeroGravity(true);

        harness.frame(60);

        expect(outcomes).toEqual(['failed']);
        expect(harness.world.flying).toEqual([]);
    });

    it('fails at once with none left', () => {
        const harness = setup({ specs });
        const { outcomes } = harness.ask(kick);

        harness.frame();

        expect(outcomes).toEqual(['failed']);
        expect(harness.last().pose).toBe('stand');
    });

    it('runs through the loose pieces', () => {
        const harness = scene();
        harness.ask(kick);
        harness.frame(2);

        expect(solid(harness.monkey)).toBe(false);
    });

    it('stops where he is when it is cut short, and goes on with those left', () => {
        const harness = scene();
        const { task } = harness.ask(kick);
        harness.until(() => harness.last().pose === 'kick');

        task.cancel();
        harness.frame();

        expect(harness.last().pose).toBe('stand');
        expect(harness.monkey.destination).toBeUndefined();
        expect(harness.carryOut(kick)).toEqual(['done']);
        expect(harness.world.loose()).toEqual([]);
    });

    it('rolls a piece along the floor when it is asked to', () => {
        const harness = setup({ specs: [spec(1, 900, 300)], loose: [1] });
        lay(harness.world, 1, { x: 450, y: 680 });
        harness.ask({ ...kick, pieces: [1], path: 'roll' });
        harness.until(() => harness.world.flying.length > 0);
        const { x, y } = harness.at(1);

        harness.frame(2);

        expect(harness.at(1).y).toBeCloseTo(y, 6);
        expect(harness.at(1).x).toBeGreaterThan(x);
    });
});

it('is when his side meets that of a piece, twice as big too', () => {
    const { ask, until, world, monkey } = setup({
        specs: twice(specs),
        bounds: TWICE,
        loose: [1, 2, 3],
    });
    lay(world, 1, { x: 900, y: 1360 });
    ask({ ...kick, pieces: [1] });
    until(() => world.flying.length > 0);
    const gap = 900 - monkey.position.x;
    expect(gap).toBeLessThanOrEqual(140);
    expect(gap).toBeGreaterThan(126);
});
