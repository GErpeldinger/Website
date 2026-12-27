// The three skies of the page, `data-time-of-day` on its root element.
export type TimeOfDay = 'night' | 'dusk' | 'day';

// From `at`, in ms since the epoch, the sky is `time`.
export interface SkyChange {
    at: number;
    time: TimeOfDay;
}

const DAY = 86_400_000;

// The sky at `now`, and how long it lasts from there, in ms. `changes` is one day of them, in
// order, and every day is taken to be like it: the sun drifts by 3 minutes a day at most, so a tab
// left open for a week needs neither a longer list nor a second computation of the sun here.
export const skyAt = (
    changes: readonly SkyChange[],
    now: number,
): { time: TimeOfDay; lasts: number } | undefined => {
    const [first] = changes;
    if (!first) {
        return undefined;
    }
    const wait = first.at - now;
    if (wait > 0) {
        // The change that just happened is not in the list: its sky is the one that the last brings
        // back. Asked again within a day, as a timer can't wait for a clock that is months late.
        const { time } = changes.at(-1) ?? first;
        return { time, lasts: Math.min(wait, DAY) };
    }
    const since = -wait % DAY;
    const at = changes.findLastIndex((change) => change.at - first.at <= since);
    const current = changes[at] ?? first;
    const next = changes[at + 1]?.at ?? first.at + DAY;
    return { time: current.time, lasts: next - first.at - since };
};
