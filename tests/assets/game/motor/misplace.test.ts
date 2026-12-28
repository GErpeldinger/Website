import { describe, expect, it, vi } from 'vitest';
import type { MonkeyRequest } from '../../../../assets/game/ports/monkey';
import { setup, spec, type Harness } from './motor_fixture';

const pieces = [spec(1, 500, 300), spec(2, 700, 200), spec(3, 850, 300)];
// He has them all in his hands.
const stacked = (mostFlying?: number): Harness => {
    const harness = setup({ specs: pieces, loose: [1, 2, 3], mostFlying });
    harness.carryOut({ type: 'scoop', pieces: [1, 2, 3] });
    expect(harness.motor.carrying).toEqual([1, 2, 3]);
    return harness;
};
const swap: MonkeyRequest = {
    type: 'misplace',
    pieces: [1, 2],
    how: 'swapped',
    gap: 100,
};

describe('misplacing the pieces in his hands', () => {
    it('puts each in the place of the other, and ends once both are there', () => {
        const harness = stacked();
        const send = vi.spyOn(harness.world, 'send');
        const { outcomes } = harness.ask(swap);

        expect(harness.world.flying).toEqual([1]);
        harness.frame(6);
        expect(harness.world.flying).toEqual([1, 2]);
        expect(send.mock.calls).toEqual([
            [1, 'disc', { stop: { x: 700, y: 200, angle: 0 } }],
            [2, 'disc', { stop: { x: 500, y: 300, angle: 0 } }],
        ]);
        harness.until(() => harness.world.astray(1));
        expect(outcomes).toEqual([]);
        harness.until(() => harness.world.astray(2));
        harness.frame();

        expect(outcomes).toEqual(['done']);
        expect(harness.at(1)).toEqual({ x: 700, y: 200 });
        expect(harness.at(2)).toEqual({ x: 500, y: 300 });
        expect(harness.motor.carrying).toEqual([3]);
    });

    it('puts each in its own place, tilted', () => {
        const harness = stacked();

        expect(
            harness.carryOut({
                type: 'misplace',
                pieces: [2, 3],
                how: 'crooked',
                gap: 0,
            }),
        ).toEqual(['done']);
        expect(harness.at(2)).toEqual({ x: 700, y: 200 });
        expect(harness.world.piece(3)).toMatchObject({
            position: { x: 850, y: 300 },
            angle: 0.35,
            pinned: false,
        });
    });

    it('never leaves them there: they go home when sent, or by themselves', () => {
        const harness = stacked();
        harness.carryOut(swap);

        expect(
            harness.carryOut({
                type: 'send',
                pieces: [2],
                path: 'arc',
                gap: 0,
            }),
        ).toEqual(['done']);
        harness.until(() => harness.world.piece(2)?.pinned === true);
        expect(harness.at(2)).toEqual({ x: 700, y: 200 });
        expect(harness.world.astray(1)).toBe(true);
        harness.until(() => harness.world.piece(1)?.pinned === true);
        expect(harness.at(1)).toEqual({ x: 500, y: 300 });
    });

    it('fails, and sends nothing, when one of them is not in his hands', () => {
        const harness = setup({ specs: pieces, loose: [1, 2] });
        harness.carryOut({ type: 'carry', piece: 1 });

        expect(harness.carryOut(swap)).toEqual(['failed']);
        expect(harness.world.flying).toEqual([]);
        expect(harness.carryOut({ ...swap, pieces: [] })).toEqual(['failed']);
        expect(harness.carryOut({ ...swap, pieces: [9] })).toEqual(['failed']);
    });

    it('fails when one is caught on the way, once the other is there', () => {
        const harness = stacked();
        const { outcomes } = harness.ask(swap);
        harness.frame(10);
        harness.world.grab(1, harness.at(1));
        harness.frame();
        expect(outcomes).toEqual([]);

        harness.until(() => outcomes.length > 0);

        expect(outcomes).toEqual(['failed']);
        expect(harness.world.astray(2)).toBe(true);
    });

    it('fails when he is thrown before the second has left', () => {
        const harness = stacked();
        const { outcomes } = harness.ask(swap);
        harness.world.grab(-1, harness.monkey.position);

        harness.until(() => outcomes.length > 0, 90);

        expect(outcomes).toEqual(['failed']);
        expect(harness.world.astray(1)).toBe(true);
        expect(harness.world.loose().map(({ id }) => id)).toContain(2);
    });

    it('is over when the page is measured again', () => {
        const harness = stacked();
        const { outcomes } = harness.ask(swap);
        harness.frame(10);

        harness.rebuild();
        harness.frame();

        expect(outcomes).toEqual(['failed']);
        expect(harness.world.allHome()).toBe(true);
    });

    it('waits for room in the air', () => {
        const harness = stacked(1);
        harness.ask(swap);

        harness.frame(30);

        expect(harness.world.flying).toEqual([1]);
        harness.until(() => harness.world.flying.includes(2), 300);
        expect(harness.world.flying).toEqual([2]);
    });
});
