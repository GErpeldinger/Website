import { describe, expect, it } from 'vitest';
import { skyAt, type SkyChange } from '../../../assets/sky/schedule';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// A winter's day, counted from an evening: the server's list starts with whatever comes next.
const EVENING = Date.UTC(2026, 11, 21, 16);
const changes: SkyChange[] = [
    { at: EVENING, time: 'dusk' },
    { at: EVENING + HOUR, time: 'night' },
    { at: EVENING + 14 * HOUR, time: 'dusk' },
    { at: EVENING + 15 * HOUR, time: 'day' },
];

describe('skyAt', () => {
    it.each([
        ['at the first change', 0, 'dusk', HOUR],
        ['during it', 0.5 * HOUR, 'dusk', 0.5 * HOUR],
        ['at the next', HOUR, 'night', 13 * HOUR],
        ['at the last', 15 * HOUR, 'day', 9 * HOUR],
        ['before the first, when the page is rendered', -HOUR, 'day', HOUR],
        ['a day later', DAY + HOUR, 'night', 13 * HOUR],
        ['a week later', 7 * DAY + 14.5 * HOUR, 'dusk', 0.5 * HOUR],
        [
            'on a clock an hour short of a day late',
            -23 * HOUR,
            'day',
            23 * HOUR,
        ],
        ['on a clock two months late', -60 * DAY, 'day', DAY],
    ])('knows the sky %s', (_when, after, time, lasts) => {
        expect(skyAt(changes, EVENING + after)).toEqual({ time, lasts });
    });

    it('stays in a sky that has just come, though it comes later tomorrow', () => {
        const justNow = EVENING - 9 * HOUR;
        const spring = changes.with(3, {
            at: justNow + DAY + 90_000,
            time: 'day',
        });
        expect(skyAt(spring, justNow + 1000)).toEqual({
            time: 'day',
            lasts: 9 * HOUR - 1000,
        });
    });

    it('knows nothing without a change', () => {
        expect(skyAt([], EVENING)).toBeUndefined();
    });
});
