import type { FrameEnvironment } from './frame';

// The first second of frames decides the tier: long enough to smooth a hiccup, short enough to
// settle before the visitor has done anything.
export const PROBE_MS = 1000;

export interface FrameProbe {
    // The average frame rate, or undefined when stopped before it finished.
    readonly result: Promise<number | undefined>;
    readonly stop: () => void;
}

// The average frame rate over PROBE_MS of frames, counted from the first one (its time is the
// start, so the page's load is not in it). A hidden tab fires no frame, so the probe waits for
// the tab to show; a change of visibility starts the count again, since the first frame back
// carries the whole time the tab was hidden.
export const probeFrameRate = (
    environment: Pick<
        FrameEnvironment,
        'request' | 'cancel' | 'watchVisibility'
    >,
): FrameProbe => {
    let handle: number | undefined;
    let start: number | undefined;
    let frames = 0;
    let finish: (fps: number | undefined) => void = () => undefined;
    const watch = new AbortController();
    const result = new Promise<number | undefined>((resolve) => {
        finish = resolve;
    });
    const onFrame = (time: number): void => {
        if (start === undefined) {
            start = time;
        } else {
            frames += 1;
        }
        const elapsed = time - start;
        if (elapsed >= PROBE_MS) {
            handle = undefined;
            watch.abort();
            finish((frames * 1000) / elapsed);
            return;
        }
        handle = environment.request(onFrame);
    };
    environment.watchVisibility(() => {
        start = undefined;
        frames = 0;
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
