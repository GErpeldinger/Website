import { describe, expect, it } from 'vitest';
import { probeFrameRate, PROBE_MS } from '../../../../assets/game/frame/probe';
import { tierFor } from '../../../../assets/game/tier/tier';

// A fake rAF: the test fires the frames itself, at the times it chooses.
interface FakeFrames {
    request: (callback: (time: number) => void) => number;
    cancel: (handle: number) => void;
    pending: () => number;
    fire: (time: number) => void;
    watchVisibility: (listener: () => void, signal: AbortSignal) => void;
    changeVisibility: () => void;
    watching: () => boolean;
}

const fakeFrames = (): FakeFrames => {
    let next = 1;
    const pending = new Map<number, (time: number) => void>();
    let listener: (() => void) | undefined;
    let signal: AbortSignal | undefined;
    return {
        watchVisibility: (onChange: () => void, until: AbortSignal): void => {
            listener = onChange;
            signal = until;
        },
        changeVisibility: (): void => {
            if (!signal?.aborted) {
                listener?.();
            }
        },
        watching: (): boolean => signal !== undefined && !signal.aborted,
        request: (callback: (time: number) => void): number => {
            const handle = next++;
            pending.set(handle, callback);
            return handle;
        },
        cancel: (handle: number): void => {
            pending.delete(handle);
        },
        pending: (): number => pending.size,
        fire: (time: number): void => {
            const callbacks = [...pending.values()];
            pending.clear();
            for (const callback of callbacks) {
                callback(time);
            }
        },
    };
};

// Fires frames every `step` ms from `from` until the probe stops asking.
const run = (frames: FakeFrames, step: number, from = 1000): void => {
    for (let time = from; frames.pending() > 0; time += step) {
        frames.fire(time);
    }
};

describe('probeFrameRate', () => {
    it('measures 60 frames a second on a steady 16.67 ms', async () => {
        const frames = fakeFrames();
        const probe = probeFrameRate(frames);
        run(frames, 1000 / 60);

        expect(await probe.result).toBeCloseTo(60, 0);
    });

    it('forgives a capable device one stall', async () => {
        const frames = fakeFrames();
        const probe = probeFrameRate(frames);
        // As many frames before the stall as after: only their order can tell it apart.
        for (const from of [0, 700]) {
            for (let frame = 0; frame <= 18; frame += 1) {
                frames.fire(from + (frame * 1000) / 60);
            }
        }

        const rate = await probe.result;
        expect(rate).toBeCloseTo(60, 0);
        expect(tierFor(rate)).toBe('full');
    });

    it('is not fooled by a device that holds a steady 30', async () => {
        const frames = fakeFrames();
        const probe = probeFrameRate(frames);
        // One frame came early.
        frames.fire(990);
        run(frames, 1000 / 30);

        const rate = await probe.result;
        expect(rate).toBeCloseTo(30, 5);
        expect(tierFor(rate)).toBe('lite');
    });

    it('measures a device that manages 20 frames a second', async () => {
        const frames = fakeFrames();
        const probe = probeFrameRate(frames);
        run(frames, 50);

        expect(await probe.result).toBeCloseTo(20, 5);
    });

    it('starts the clock at the first frame, not at zero', async () => {
        const frames = fakeFrames();
        const probe = probeFrameRate(frames);
        run(frames, 100, 5_000_000);

        expect(await probe.result).toBeCloseTo(10, 5);
    });

    it('keeps measuring until a full PROBE_MS has passed', async () => {
        const frames = fakeFrames();
        let settled = false;
        void probeFrameRate(frames).result.then(() => {
            settled = true;
        });
        frames.fire(0);
        frames.fire(PROBE_MS - 1);
        await Promise.resolve();
        expect(settled).toBe(false);
        expect(frames.pending()).toBe(1);

        frames.fire(PROBE_MS);
        await Promise.resolve();
        expect(settled).toBe(true);
        expect(frames.pending()).toBe(0);
    });

    it('starts again when the tab comes back, whatever the hidden gap', async () => {
        const frames = fakeFrames();
        const probe = probeFrameRate(frames);
        for (let time = 0; time <= 500; time += 100) {
            frames.fire(time);
        }
        frames.changeVisibility();
        run(frames, 1000 / 60, 10_500);

        expect(await probe.result).toBeCloseTo(60, 0);
    });

    it('listens to the tab until it finishes, or is stopped', async () => {
        const finished = fakeFrames();
        const done = probeFrameRate(finished);
        expect(finished.watching()).toBe(true);
        run(finished, 100);
        await done.result;
        expect(finished.watching()).toBe(false);

        const stopped = fakeFrames();
        probeFrameRate(stopped).stop();
        expect(stopped.watching()).toBe(false);
    });

    it('measures nothing once stopped, and stops asking for frames', async () => {
        const frames = fakeFrames();
        const probe = probeFrameRate(frames);
        frames.fire(0);
        probe.stop();

        expect(await probe.result).toBeUndefined();
        expect(frames.pending()).toBe(0);
    });

    it('keeps its result when stopped after it finished', async () => {
        const frames = fakeFrames();
        const probe = probeFrameRate(frames);
        run(frames, 100);
        probe.stop();

        expect(await probe.result).toBeCloseTo(10, 5);
    });
});
