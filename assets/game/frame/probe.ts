import type { FrameEnvironment } from './frame';

// The first second of frames decides the tier: long enough to smooth a hiccup, short enough to
// settle before the visitor has done anything.
export const PROBE_MS = 1000;

export interface FrameProbe {
    // The usual frame rate, or undefined when stopped before it finished.
    readonly result: Promise<number | undefined>;
    readonly stop: () => void;
}

const median = (values: number[]): number => {
    const half = Math.floor(values.length / 2);
    const [middle = 0] = values.sort((a, b) => a - b).slice(half);
    return middle;
};

// The rate of the median frame over PROBE_MS, counted from the first one (its time is the start, so
// the page's load is not in it): a stall while the page loads says nothing about the device. A
// change of visibility starts again: the first frame back carries the whole time the tab was hidden.
export const probeFrameRate = (
    environment: Pick<
        FrameEnvironment,
        'request' | 'cancel' | 'watchVisibility'
    >,
): FrameProbe => {
    let handle: number | undefined;
    let start: number | undefined;
    let last = 0;
    let intervals: number[] = [];
    let finish: (fps: number | undefined) => void = () => undefined;
    const watch = new AbortController();
    const result = new Promise<number | undefined>((resolve) => {
        finish = resolve;
    });
    const onFrame = (time: number): void => {
        if (start === undefined) {
            start = time;
        } else {
            intervals.push(time - last);
        }
        last = time;
        if (time - start >= PROBE_MS) {
            handle = undefined;
            watch.abort();
            finish(1000 / median(intervals));
            return;
        }
        handle = environment.request(onFrame);
    };
    environment.watchVisibility(() => {
        start = undefined;
        intervals = [];
    }, watch.signal);
    handle = environment.request(onFrame);
    return {
        result,
        stop: (): void => {
            if (handle !== undefined) {
                environment.cancel(handle);
                handle = undefined;
            }
            watch.abort();
            finish(undefined);
        },
    };
};
