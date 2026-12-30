import { afterEach, beforeEach, onTestFinished, vi } from 'vitest';

// For a file whose tests put elements on the page and take the browser's frames over: the next
// one starts from an empty page and the browser's own.
export const cleanUpAfterEach = (): void => {
    afterEach(() => {
        document.body.innerHTML = '';
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });
};

// An element of the page with these data attributes, in this box if it matters where it is.
export const place = (data: DOMStringMap, box?: DOMRect): HTMLElement => {
    const element = document.createElement('i');
    Object.assign(element.dataset, data);
    if (box) {
        element.getBoundingClientRect = (): DOMRect => box;
    }
    document.body.append(element);
    return element;
};

interface Frames {
    pending: () => number;
    step: (count: number) => void;
}

// The browser's frames, run by hand, `ms` apart on a clock of their own.
export const framesEvery = (ms: number): Frames => {
    const callbacks: (() => void)[] = [];
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) =>
        callbacks.push(callback),
    );
    let time = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => time);
    return {
        pending: () => callbacks.length,
        step: (count): void => {
            for (let i = 0; i < count; i++) {
                time += ms;
                for (const callback of callbacks.splice(0)) {
                    callback();
                }
            }
        },
    };
};

export type Seen = [type: string, clientX: number, clientY: number][];

const listen = (seen: Seen, types: string[]): Seen => {
    const stop = new AbortController();
    onTestFinished(() => {
        stop.abort();
    });
    for (const type of types) {
        window.addEventListener(
            type,
            (event) => {
                const { clientX, clientY } = event as PointerEvent;
                seen.push([type, clientX, clientY]);
            },
            { signal: stop.signal },
        );
    }
    return seen;
};

// What the window hears from the pointer until the end of the test.
export const pointerLog = (...types: string[]): Seen => listen([], types);

// For a file whose tests all watch the hand: the frames, 100 ms apart, and what is pressed and let go of, afresh
// in each.
export const watchTheHand = (): { frames: Frames; seen: Seen } => {
    const seen: Seen = [];
    let frames: Frames;
    beforeEach(() => {
        frames = framesEvery(100);
        seen.length = 0;
        listen(seen, ['pointerdown', 'pointerup']);
    });
    cleanUpAfterEach();
    return {
        frames: {
            pending: () => frames.pending(),
            step: (count): void => {
                frames.step(count);
            },
        },
        seen,
    };
};
