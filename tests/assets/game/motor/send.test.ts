import { describe, expect, it, vi } from 'vitest';
import { send } from '../../../../assets/game/motor/send';
import type { Outcome } from '../../../../assets/game/ports/motor';
import { setup, spec, type Harness } from './motor_fixture';

// Sends the pieces with frames of `frame` ms; `left` says when each was let go.
const run = (
    pieces: number[],
    gap: number,
    {
        frame = 10,
        stuck = [] as number[],
        room = (time: number): boolean => time >= 0,
    } = {},
): { left: [number, number][]; outcome: Outcome; time: number } => {
    const left: [number, number][] = [];
    let time = 0;
    const steps = send(
        pieces,
        gap,
        () => frame,
        () => room(time),
        (id) => {
            left.push([id, time]);
            return !stuck.includes(id);
        },
    );
    for (;;) {
        const step = steps.next();
        if (step.done) {
            return { left, outcome: step.value, time };
        }
        time += frame;
    }
};

it('lets the first go at once and the others the gap apart, and ends with the last', () => {
    expect(run([5, 3, 8], 60)).toEqual({
        left: [
            [5, 0],
            [3, 60],
            [8, 120],
        ],
        outcome: 'done',
        time: 120,
    });
});

it('keeps the rhythm when the frames are slower than the gap', () => {
    expect(run([1, 2, 3, 4], 60, { frame: 100 }).left).toEqual([
        [1, 0],
        [2, 100],
        [3, 200],
        [4, 200],
    ]);
});

it('goes on past a piece that cannot leave, and fails only if none did', () => {
    expect(run([1, 2], 60, { stuck: [1] }).outcome).toBe('done');
    expect(run([1, 2], 60, { stuck: [2] }).outcome).toBe('done');
    expect(run([1, 2], 60, { stuck: [1, 2] }).outcome).toBe('failed');
    expect(run([], 60).outcome).toBe('failed');
});

it('holds the next one back until there is room in the air, then makes up for the wait', () => {
    expect(
        run([1, 2, 3], 60, { room: (time) => time < 50 || time >= 200 }).left,
    ).toEqual([
        [1, 0],
        [2, 200],
        [3, 200],
    ]);
});

describe('sending pieces home', () => {
    const pieces = [spec(1, 500, 300), spec(2, 700, 300), spec(3, 850, 300)];
    const scene = (): Harness => setup({ specs: pieces, loose: [1, 2, 3] });
    const flying = ({ world }: Harness): boolean[] =>
        pieces.map(({ id }) => world.piece(id)?.taken === true);

    it('lets them go one after the other, and ends once the last has left, not landed', () => {
        const harness = scene();

        const { outcomes } = harness.ask({
            type: 'send',
            pieces: [2, 3],
            path: 'arc',
            gap: 60,
        });

        expect(flying(harness)).toEqual([false, true, false]);
        expect(harness.motor.busy).toBe(true);
        harness.frame(3);
        expect(outcomes).toEqual([]);
        expect(flying(harness)).toEqual([false, true, false]);
        harness.frame();
        expect(outcomes).toEqual(['done']);
        expect(flying(harness)).toEqual([false, true, true]);
        expect(harness.motor.busy).toBe(false);

        harness.until(() => harness.world.resting);
        expect(harness.world.piece(1)?.pinned).toBe(false);
        expect(harness.world.piece(2)?.pinned).toBe(true);
        expect(harness.world.piece(3)?.pinned).toBe(true);
    });

    it('sends the one in his hands from there, along the path asked, and frees them', () => {
        const harness = scene();
        harness.carryOut({ type: 'carry', piece: 1 });
        harness.frame();
        const send = vi.spyOn(harness.world, 'send');
        const from = harness.at(1);

        harness.ask({ type: 'send', pieces: [1], path: 'disc', gap: 0 });

        expect(send.mock.calls).toEqual([[1, 'disc']]);
        expect(harness.motor.carrying).toBeUndefined();
        expect(harness.last().pose).toBe('stand');
        expect(harness.at(1)).toEqual(from);
        harness.until(() => harness.world.piece(1)?.pinned === true);
        expect(harness.at(1)).toEqual({ x: 500, y: 300 });
    });

    it('keeps what he holds when another leaves, or when it cannot', () => {
        const harness = scene();
        harness.carryOut({ type: 'carry', piece: 1 });

        harness.ask({ type: 'send', pieces: [2], path: 'arc', gap: 0 });
        expect(harness.motor.carrying).toBe(1);

        vi.spyOn(harness.world, 'send').mockReturnValue(false);
        const refused = harness.ask({
            type: 'send',
            pieces: [1],
            path: 'arc',
            gap: 0,
        });
        expect(refused.outcomes).toEqual(['failed']);
        expect(harness.motor.carrying).toBe(1);
    });

    it('has no more of them in the air at once than the device can take', () => {
        const harness = setup({
            specs: pieces,
            loose: [1, 2, 3],
            mostFlying: 2,
        });
        const { outcomes } = harness.ask({
            type: 'send',
            pieces: [1, 2, 3],
            path: 'arc',
            gap: 0,
        });
        expect(flying(harness)).toEqual([true, true, false]);

        let most = 0;
        harness.until(() => {
            most = Math.max(most, harness.world.flying.length);
            return outcomes.length > 0;
        });

        expect(outcomes).toEqual(['done']);
        expect(most).toBe(2);
        expect(harness.world.piece(3)?.taken).toBe(true);
    });

    it('is cut short: what has left flies on, what has not stays', () => {
        const harness = scene();
        const { task, outcomes } = harness.ask({
            type: 'send',
            pieces: [2, 3],
            path: 'arc',
            gap: 60,
        });

        task.cancel();
        harness.until(() => harness.world.resting);

        expect(outcomes).toEqual([]);
        expect(harness.world.piece(2)?.pinned).toBe(true);
        expect(harness.world.piece(3)?.pinned).toBe(false);
    });

    it('fails when none can leave: they are home', () => {
        const harness = setup({ specs: pieces });

        const { outcomes } = harness.ask({
            type: 'send',
            pieces: [1, 2],
            path: 'arc',
            gap: 0,
        });

        expect(outcomes).toEqual(['failed']);
    });
});
