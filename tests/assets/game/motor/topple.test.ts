import { describe, expect, it } from 'vitest';
import { apart } from '../../../../assets/game/motor/stack';
import { setup, spec, type Harness, TWICE, twice } from './motor_fixture';

const LOOSE = 8;
const stacked = (count: number): Harness => {
    const ids = [1, 2, 3].slice(0, count);
    const harness = setup({
        specs: ids.map((id) =>
            spec(id, 400 + id * 60, 300, { width: 40, height: 40 }),
        ),
        loose: ids,
    });
    harness.carryOut({ type: 'scoop', pieces: ids });
    expect(harness.motor.carrying).toEqual(ids);
    return harness;
};

describe('a stack that topples', () => {
    it('comes apart over his head, to one side then the other', () => {
        const harness = stacked(3);
        const { outcomes } = harness.ask({ type: 'topple', ms: 160 });
        const { x } = harness.monkey.position;
        const from = [1, 2, 3].map((id) => harness.at(id).x - x);

        // Half of the way, and they are not half of the way apart yet.
        harness.frame(4);
        [1, 2, 3].forEach((id, level) => {
            expect(
                Math.abs(harness.at(id).x - x - (from[level] ?? 0)),
            ).toBeLessThan(25);
            expect(Math.abs(harness.world.piece(id)?.angle ?? 1)).toBeLessThan(
                0.4,
            );
        });
        harness.frame(5);
        expect(outcomes).toEqual([]);
        expect(harness.motor.carrying).toEqual([1, 2, 3]);
        [1, 2, 3].forEach((id, level) => {
            const moved = harness.at(id).x - x - (from[level] ?? 0);
            expect(Math.sign(moved)).toBe(level === 1 ? 1 : -1);
            expect(Math.abs(moved)).toBeGreaterThan(20);
            expect(Math.sign(harness.world.piece(id)?.angle ?? 0)).toBe(
                Math.sign(moved),
            );
        });
    });

    it('then falls on both sides of him, going on apart', () => {
        const harness = stacked(3);

        expect(harness.carryOut({ type: 'topple', ms: 160 })).toEqual(['done']);
        expect(harness.motor.carrying).toEqual([]);
        const { x } = harness.monkey.position;
        const before = [1, 2, 3].map((id) => harness.at(id));
        harness.frame(6);
        [1, 2, 3].forEach((id, level) => {
            const { x: from = 0, y = 0 } = before[level] ?? {};
            const at = harness.at(id);
            const side = level === 1 ? 1 : -1;

            expect(Math.sign(from - x)).toBe(side);
            // 0.05 px a step for each px they are apart already, less the air.
            expect((at.x - from) / (6 * apart(level, 1).x * 0.05)).toBeCloseTo(
                0.95,
                1,
            );
            expect(at.y).toBeGreaterThan(y);
        });
        expect(harness.world.loose()).toHaveLength(3);
    });

    it('is nothing without a stack', () => {
        const harness = setup();

        expect(harness.carryOut({ type: 'topple', ms: 160 })).toEqual([
            'failed',
        ]);
    });

    it('is whole again when something else is asked meanwhile', () => {
        const harness = stacked(2);
        const { outcomes } = harness.ask({ type: 'topple', ms: 160 });
        harness.frame(5);

        harness.ask({ type: 'stop' });
        harness.frame();

        expect(outcomes).toEqual(['failed']);
        expect(harness.motor.carrying).toEqual([1, 2]);
        expect(
            Math.abs(harness.at(1).x - harness.monkey.position.x),
        ).toBeLessThan(5);
    });

    it('falls past him without a blow', () => {
        const harness = setup({
            specs: [spec(1, 400, 300), spec(2, 500, 300)],
            loose: [1, 2],
        });
        harness.carryOut({ type: 'scoop', pieces: [1, 2] });
        harness.frame(30);
        const { y } = harness.monkey.position;

        harness.ask({ type: 'topple', ms: 160 });
        // The loose pieces do not collide with him from the start.
        expect((harness.monkey.body.collisionFilter.mask ?? 0) & LOOSE).toBe(0);
        let moved = 0;
        for (let i = 0; i < 95; i++) {
            harness.frame();
            moved = Math.max(moved, Math.abs(harness.monkey.position.y - y));
        }

        expect(harness.motor.carrying).toEqual([]);
        expect(moved).toBeLessThan(2);
        expect(harness.heard('monkey.hit')).toEqual([]);
    });
});

it('comes apart twice as far when he is twice as big', () => {
    const fallen = (big: boolean): number[] => {
        const specs = [spec(1, 460, 300, { width: 40, height: 40 })];
        const harness = setup({
            specs: big ? twice(specs) : specs,
            ...(big && { bounds: TWICE, monkeyAt: 600 }),
            loose: [1],
        });
        harness.carryOut({ type: 'scoop', pieces: [1] });
        harness.carryOut({ type: 'topple', ms: 160 });
        const from = harness.at(1).x;
        harness.frame();
        return [from - harness.monkey.position.x, harness.at(1).x - from];
    };
    const [[apart = 0, on = 0], [his = 0, other = 0]] = [
        fallen(true),
        fallen(false),
    ];
    // What it goes on at is as much more.
    expect(apart / his).toBeCloseTo(2, 1);
    expect(on / other).toBeCloseTo(2, 1);
});
