import { browserEnvironment, type FrameEnvironment } from './frame';

// How long the work holds the page at once, in ms, whatever the machine.
const SLICE = 8;

// Does a long piece of work a little at a time, after `wait` ms: the page draws and hears between two slices.
// What it gives back drops the work.
export const inSlices = <Result>(
    work: Generator<void, Result>,
    done: (result: Result) => void,
    {
        wait,
        environment = browserEnvironment,
    }: {
        wait: number;
        environment?:
            | Pick<FrameEnvironment, 'now' | 'timeout' | 'clearTimeout'>
            | undefined;
    },
): (() => void) => {
    let handle: number;
    const slice = (): void => {
        const start = environment.now();
        let step = work.next();
        while (!step.done && environment.now() - start < SLICE) {
            step = work.next();
        }
        if (step.done) {
            done(step.value);
        } else {
            handle = environment.timeout(slice, 0);
        }
    };
    handle = environment.timeout(slice, wait);
    return () => {
        environment.clearTimeout(handle);
    };
};
