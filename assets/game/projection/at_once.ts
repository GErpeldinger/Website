// Does without a pause what can take some.
export const atOnce = <Result>(work: Generator<void, Result>): Result => {
    let step = work.next();
    while (!step.done) {
        step = work.next();
    }
    return step.value;
};
