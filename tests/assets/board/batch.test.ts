import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Batch } from '../../../assets/board/batch';

const send = vi.fn();
let batch: Batch;

beforeEach(() => {
    vi.useFakeTimers();
    send.mockClear();
    batch = new Batch(send);
});

afterEach(() => {
    vi.useRealTimers();
});

it('sends what happened in 3 s as one count of each action', () => {
    batch.add('bombs');
    vi.advanceTimersByTime(1000);
    batch.add('throws');
    batch.add('bombs');
    vi.advanceTimersByTime(1999);
    expect(send).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(send.mock.calls).toEqual([[{ bombs: 2, throws: 1 }]]);
});

it('starts again from nothing for the next ones', () => {
    batch.add('bombs');
    vi.advanceTimersByTime(3000);
    batch.add('repairs');
    vi.advanceTimersByTime(3000);

    expect(send.mock.calls).toEqual([[{ bombs: 1 }], [{ repairs: 1 }]]);
});

it('sends nothing when nothing happened', () => {
    vi.advanceTimersByTime(10_000);
    batch.flush();

    expect(send).not.toHaveBeenCalled();
});

it('sends at once when flushed, and not again later', () => {
    batch.add('bombs');
    batch.flush();
    expect(send.mock.calls).toEqual([[{ bombs: 1 }]]);

    vi.advanceTimersByTime(1000);
    batch.add('throws');
    vi.advanceTimersByTime(2999);
    expect(send).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(send).toHaveBeenCalledTimes(2);
});
