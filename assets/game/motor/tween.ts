const smooth = (t: number): number => t * t * (3 - 2 * t);

export const lerp = (from: number, to: number, t: number): number =>
    from + (to - from) * t;

// Calls `apply` with 0 to 1, eased, each frame for `time` ms, the last time with 1.
export function* tween(
    time: number,
    elapsed: () => number,
    apply: (progress: number) => void,
): Generator<void> {
    let spent = 0;
    for (;;) {
        apply(smooth(Math.min(1, spent / time)));
        if (spent >= time) {
            return;
        }
        yield;
        // The frame that comes after the yield: the one before is spent already.
        spent += elapsed();
    }
}
