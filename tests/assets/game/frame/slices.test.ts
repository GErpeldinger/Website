import { beforeEach, expect, it, vi } from 'vitest';
import { inSlices } from '../../../../assets/game/frame/slices';
import { FakeBrowser } from './fake_environment';

let browser: FakeBrowser;
let steps: number;
const done = vi.fn();
// Work of so many steps, each of so many ms.
const work = function* (count: number, ms: number): Generator<void, string> {
    for (let i = 0; i < count; i += 1) {
        browser.time += ms;
        steps += 1;
        yield;
    }
    return 'picture';
};

beforeEach(() => {
    browser = new FakeBrowser();
    steps = 0;
    done.mockClear();
});

it('works a few ms at a time, and lets the page go on between', () => {
    inSlices(work(7, 3), done, { wait: 160, environment: browser });
    expect([...browser.timeouts.values()].map(({ delay }) => delay)).toEqual([
        160,
    ]);
    expect(steps).toBe(0);
    const seen: number[] = [];
    while (browser.timeouts.size > 0) {
        browser.fireTimeout();
        seen.push(steps);
        expect(
            [...browser.timeouts.values()].every(({ delay }) => delay === 0),
        ).toBe(true);
    }
    expect(seen).toEqual([3, 6, 7]);
    expect(done).toHaveBeenCalledExactlyOnceWith('picture');
});

it('stops at the end of a slice, not after', () => {
    inSlices(work(4, 4), done, { wait: 0, environment: browser });
    browser.fireTimeout();
    expect(steps).toBe(2);
    expect(done).not.toHaveBeenCalled();
});

it('is dropped before it starts, or between two slices', () => {
    inSlices(work(9, 4), done, { wait: 0, environment: browser })();
    expect(browser.timeouts.size).toBe(0);
    const drop = inSlices(work(9, 4), done, { wait: 0, environment: browser });
    browser.fireTimeout();
    drop();
    expect(browser.timeouts.size).toBe(0);
    expect(done).not.toHaveBeenCalled();
});

it('runs in the browser', async () => {
    const result = await new Promise((resolve) => {
        inSlices(work(3, 0), resolve, { wait: 0 });
    });
    expect(result).toBe('picture');
});
