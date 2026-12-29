import { describe, expect, it } from 'vitest';
import { traitsOf } from '../../../../assets/game/physics/kinds';
import { lay } from '../physics/world_fixture';
import { put, setup, spec, type Harness } from './motor_fixture';

const WIDTH = 1000;
const FLOOR = 700;

// The same numbers for the same seed (mulberry32).
const seeded = (seed: number) => (): number => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

const letter = (id: number, width: number): ReturnType<typeof spec> =>
    spec(id, 200, 100, {
        kind: 'letter',
        traits: traitsOf('letter', {}),
        width,
        height: 90,
    });

describe('walking on what lies on the floor', () => {
    it.each([9, 12, 18, 19.5, 21])(
        'gets to a spot under him from a loose letter %f px thick',
        (thick) => {
            for (const pace of ['walk', 'run'] as const) {
                const { world, monkey, frame, carryOut } = setup({
                    specs: [letter(1, thick)],
                    loose: [1],
                });
                lay(world, 1, { x: 500, y: FLOOR - thick / 2 }, Math.PI / 2);
                frame(60);
                put(monkey, { x: 500, y: FLOOR - thick - 35 });
                frame(30);
                expect(monkey.onFloor).toBe(false);

                expect(
                    carryOut({ type: 'go', to: { x: 510 }, pace }, 120),
                ).toEqual(['done']);
            }
        },
    );

    it('gets past a loose block too tall for him, up on another one', () => {
        const { world, monkey, frame, carryOut } = setup({
            specs: [
                spec(1, 400, 200, { width: 300, height: 44 }),
                spec(2, 800, 200, { width: 120, height: 200 }),
            ],
            loose: [1, 2],
        });
        lay(world, 1, { x: 728, y: FLOOR - 22 });
        lay(world, 2, { x: 939, y: FLOOR - 100 });
        frame(60);
        put(monkey, { x: 720, y: FLOOR - 44 - 36 });
        frame(60);

        expect(carryOut({ type: 'go', to: { x: 900 } }, 600)).toEqual(['done']);
        expect(monkey.onFloor).toBe(true);
    });

    // Blocks and letters thrown down in a heap at a side of the page, and him on top.
    const heap = (seed: number): { harness: Harness; to: number } => {
        const random = seeded(seed);
        const left = random() < 0.5;
        const from = (away: number): number => (left ? away : WIDTH - away);
        const ids = Array.from(
            { length: 1 + Math.floor(random() * 4) },
            (_, id) => id,
        );
        const harness = setup({
            specs: ids.map((id) =>
                random() < 0.5
                    ? spec(id, 200, 100, {
                          width: 80 + random() * 236,
                          height: 42,
                      })
                    : letter(id, 16 + random() * 60),
            ),
            loose: ids,
        });
        for (const id of ids) {
            const x = from(random() * 160 + 30);
            lay(harness.world, id, { x, y: 640 - id * 70 }, random() * 6.28);
        }
        harness.frame(5);
        const x = from(random() * 150 + 25);
        put(harness.monkey, { x, y: 350 - random() * 200 });
        harness.frame(90);
        const across = random() < 0.5;
        return {
            harness,
            to: across ? from(WIDTH - 30) : from(25 + random() * 150),
        };
    };

    it.each([5, 38, 64, 103, 112])(
        'ends in a heap of them at the wall: heap %i',
        (seed) => {
            const { harness, to } = heap(seed);
            expect(
                harness.carryOut({ type: 'go', to: { x: to } }, 720),
            ).toHaveLength(1);
        },
    );
});
