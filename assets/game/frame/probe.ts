import type { Rhythm } from '../tier/tier';
import type { FrameEnvironment } from './frame';
import type { Pixel } from './pixel';

// The first second of frames decides the tier: long enough to smooth a hiccup, short enough to
// settle before the visitor has done anything.
export const PROBE_MS = 1000;

// How far from the usual frame one that took as long may be: a turn of a 120 Hz screen is a quarter of a
// frame at 30.
const SAME = 0.1;

export interface FrameProbe {
    // Undefined when stopped before it finished.
    readonly result: Promise<Rhythm | undefined>;
    readonly stop: () => void;
}

const median = (values: number[]): number => {
    const half = Math.floor(values.length / 2);
    const [middle = 0] = values.sort((a, b) => a - b).slice(half);
    return middle;
};

const rhythmOf = (intervals: number[]): Rhythm => {
    const usual = median(intervals);
    const same = intervals.filter(
        (interval) => Math.abs(interval - usual) <= usual * SAME,
    );
    return { fps: 1000 / usual, steady: same.length / intervals.length };
};

// The rhythm of the frames over PROBE_MS, counted from the first one (its time is the start, so the page's
// load is not in it): a stall while the page loads says nothing about the device. A change of visibility
// starts again: the first frame back carries the whole time the tab was hidden.
export const probeFrames = (
    environment: Pick<
        FrameEnvironment,
        'request' | 'cancel' | 'watchVisibility'
    >,
    pixel: Pixel,
): FrameProbe => {
    let handle: number | undefined;
    let start: number | undefined;
    let last = 0;
    let intervals: number[] = [];
    let resolve: (rhythm: Rhythm | undefined) => void = () => undefined;
    const watch = new AbortController();
    const result = new Promise<Rhythm | undefined>((settle) => {
        resolve = settle;
    });
    const finish = (rhythm?: Rhythm): void => {
        watch.abort();
        pixel.remove();
        resolve(rhythm);
    };
    const onFrame = (time: number): void => {
        if (start === undefined) {
            start = time;
        } else {
            intervals.push(time - last);
        }
        last = time;
        if (time - start >= PROBE_MS) {
            handle = undefined;
            finish(rhythmOf(intervals));
            return;
        }
        pixel.change();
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
            finish();
        },
    };
};
