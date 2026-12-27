import { expect, it } from 'vitest';
import { send } from '../../../../assets/game/motor/send';
import type { Outcome } from '../../../../assets/game/ports/motor';

// Sends the pieces with frames of `frame` ms; `left` says when each was let go.
const run = (
    pieces: number[],
    gap: number,
    { frame = 10, stuck = [] as number[] } = {},
): { left: [number, number][]; outcome: Outcome; time: number } => {
    const left: [number, number][] = [];
    let time = 0;
    const steps = send(
        pieces,
        gap,
        () => frame,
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
