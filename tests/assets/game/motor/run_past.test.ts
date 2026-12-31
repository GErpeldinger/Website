import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import type { MoveContext } from '../../../../assets/game/motor/move';
import { looseNow, runPast } from '../../../../assets/game/motor/run_past';
import { MONKEY } from '../../../../assets/game/physics/world';
import {
    lay,
    put,
    setup,
    spec,
    type Harness,
    TWICE,
    twice,
} from './motor_fixture';

const specs = [spec(1, 400, 680), spec(2, 600, 680), spec(3, 800, 680)];

// Runs past the pieces frame by frame; gives back which he passed, and where he was then.
const run = (
    harness: Harness,
    ids: number[],
    meanwhile: (frame: number) => void = () => undefined,
    ready?: () => boolean,
): { passed: number[]; at: number[]; speeds: number[]; thrown: boolean } => {
    const passed: number[] = [];
    // He passed one held, or tumbling.
    let thrown = false;
    const at: number[] = [];
    const speeds: number[] = [];
    harness.monkey.passThrough(true);
    const steps = runPast(
        {
            world: () => harness.world,
            body: () => harness.monkey,
            stance: {},
        } as unknown as MoveContext,
        ids,
        'run',
        {
            near: () => 30,
            ready,
            passing: (id) => {
                passed.push(id);
                at.push(harness.monkey.position.x);
                thrown ||= harness.world.monkeyHeld || harness.monkey.tumbling;
            },
        },
    );
    for (let i = 0; i < 600 && steps.next().done !== true; i++) {
        harness.frame();
        speeds.push(Math.abs(harness.monkey.body.velocity.x));
        meanwhile(i);
    }
    return { passed, at, speeds, thrown };
};

describe('a piece he can go for', () => {
    it('is loose, and in nobody’s hands', () => {
        const { world } = setup({ specs, loose: [1, 2] });

        expect(looseNow(world, 1)?.position.x).toBeCloseTo(400, 0);
        expect(looseNow(world, 3)).toBeUndefined();
        expect(looseNow(world, 99)).toBeUndefined();
        world.take(1);
        expect(looseNow(world, 1)).toBeUndefined();
        world.grab(2, { x: 600, y: 680 });
        expect(looseNow(world, 2)).toBeUndefined();
    });
});

describe('running past pieces', () => {
    it('passes each at the distance it is told, without stopping before the last', () => {
        const harness = setup({ specs, loose: [1, 2, 3] });

        const { passed, at, speeds } = run(harness, [1, 2, 3]);

        expect(passed).toEqual([1, 2, 3]);
        for (const [index, x] of [400, 600, 800].entries()) {
            const gap = x - (at[index] ?? 0);
            expect(gap).toBeGreaterThan(20);
            expect(gap).toBeLessThanOrEqual(30);
        }
        // 500 px, less the last 30, at 6.5 px per step.
        expect(speeds.length).toBeLessThan(76);
        expect(Math.min(...speeds.slice(1))).toBeGreaterThan(3);
        expect(harness.monkey.destination).toBeUndefined();
        expect(harness.monkey.body.velocity.x).toBe(0);
    });

    it('goes both ways, and leaves out a piece that is home or gone on the way', () => {
        const harness = setup({ specs, monkeyAt: 700, loose: [1, 2] });

        const { passed } = run(harness, [3, 2, 1], (frame) => {
            if (frame === 5) {
                harness.world.restore(2);
            }
        });

        expect(passed).toEqual([1]);
    });

    it('tells the one he goes for at each frame, while it is there to be had', () => {
        const harness = setup({ specs, loose: [1, 2] });
        const told: [number, number][] = [];
        harness.monkey.passThrough(true);
        const steps = runPast(
            {
                world: () => harness.world,
                body: () => harness.monkey,
                stance: {},
            } as unknown as MoveContext,
            [1, 2],
            'run',
            {
                near: () => 30,
                passing: () => undefined,
                going: (id, { position }) => {
                    told.push([id, position.x]);
                },
            },
        );
        for (let i = 0; i < 600 && steps.next().done !== true; i++) {
            harness.frame();
        }

        expect(told.length).toBeGreaterThan(20);
        expect(new Set(told.map(([id]) => id))).toEqual(new Set([1, 2]));
        expect(told[0]?.[1]).toBeCloseTo(400, 0);
    });

    it('counts the distance to the pixel', () => {
        const harness = setup({ specs, loose: [1] });
        Body.setPosition(harness.monkey.body, { x: 370, y: 665 });
        lay(harness.world, 1, { x: 400, y: 680 });

        expect(run(harness, [1])).toMatchObject({ passed: [1], speeds: [] });
    });

    it('passes at once the one at his feet, and does nothing without any', () => {
        const harness = setup({ specs, monkeyAt: 380, loose: [1] });

        expect(run(harness, [1])).toMatchObject({ passed: [1], speeds: [] });
        expect(run(harness, []).speeds).toEqual([]);
    });

    it('goes up to one he is not ready for, and waits there', () => {
        const harness = setup({ specs, loose: [1] });
        const { monkey } = harness;
        let frames = 0;

        const { passed, at, speeds } = run(
            harness,
            [1],
            (frame) => {
                frames = frame;
            },
            () => frames >= 60,
        );

        expect(passed).toEqual([1]);
        expect(at[0]).toBeGreaterThanOrEqual(390);
        expect(speeds.length).toBe(61);
        expect(speeds.at(-1)).toBeCloseTo(0, 1);
        expect(monkey.destination).toBeUndefined();
    });

    it('passes none while he is held, and goes on once he is on his feet', () => {
        const harness = setup({ specs, loose: [1, 2] });
        const { monkey, world } = harness;
        const held: number[] = [];

        const { passed, thrown } = run(harness, [1, 2], (frame) => {
            if (frame === 5) {
                world.grab(MONKEY, monkey.position);
            } else if (frame > 5 && frame < 100) {
                // Over the first one, close to the floor.
                world.drag({ x: 400, y: 640 });
                held.push(Math.abs(monkey.position.x - 400));
            } else if (frame === 100) {
                world.release({ x: 0, y: 0 });
            }
        });

        expect(Math.min(...held)).toBeLessThan(5);
        expect({ passed, thrown }).toEqual({ passed: [1, 2], thrown: false });
    });

    it('passes none while he tumbles over it', () => {
        const harness = setup({ specs, loose: [2] });
        const { monkey } = harness;
        const over: boolean[] = [];

        const { passed, thrown } = run(harness, [2], (frame) => {
            if (frame === 0) {
                monkey.struck();
                put(monkey, { x: 320, y: 620 }, { x: 14, y: -3 });
            }
            if (Math.abs(monkey.position.x - 600) <= 30) {
                over.push(monkey.tumbling);
            }
        });

        expect(over[0]).toBe(true);
        expect({ passed, thrown }).toEqual({ passed: [2], thrown: false });
    });

    it('ends where he is once nothing weighs, passing no more', () => {
        const harness = setup({ specs, loose: [1, 2] });
        const { monkey, world } = harness;
        let passedFirst = 0;

        const { passed, speeds } = run(harness, [1, 2], (frame) => {
            if (passedFirst === 0 && monkey.position.x > 380) {
                passedFirst = frame + 1;
                world.setZeroGravity(true);
            }
        });

        expect(passed).toEqual([1]);
        expect(speeds).toHaveLength(passedFirst);
        expect(monkey.destination).toBeUndefined();
    });

    it.each([
        [60, true],
        [61, false],
    ])('has one %d px under him within reach: %s', (below, atOnce) => {
        const harness = setup({ specs, loose: [1] });
        Body.setPosition(harness.monkey.body, { x: 300, y: 500 });
        lay(harness.world, 1, { x: 300, y: 500 + below });

        expect(run(harness, [1]).speeds.length === 0).toBe(atOnce);
    });

    it('reaches one that lies higher, as he does to carry it', () => {
        const harness = setup({ specs, loose: [1] });
        lay(harness.world, 1, { x: 300, y: 300 });

        expect(run(harness, [1])).toMatchObject({ passed: [1], speeds: [] });
    });
});

it('is out of his reach twice as far under him when he is twice as big', () => {
    const passes = (under: number): boolean => {
        const harness = setup({
            specs: twice(specs),
            bounds: TWICE,
            loose: [1],
        });
        lay(harness.world, 1, { x: 600, y: 1360 });
        put(harness.monkey, { x: 600, y: 1360 - under });
        const passed: number[] = [];
        runPast(
            {
                world: () => harness.world,
                body: () => harness.monkey,
                stance: {},
            } as unknown as MoveContext,
            [1],
            'run',
            {
                near: () => 30,
                passing: (id) => {
                    passed.push(id);
                },
            },
        ).next();
        return passed.length > 0;
    };
    expect(passes(119)).toBe(true);
    expect(passes(121)).toBe(false);
});
