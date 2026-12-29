import { describe, expect, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import { shinUp } from '../../../../assets/game/physics/shin';
import { drawn } from './sampled';

// Up, then to the left under the eave.
const BENT = [
    { x: 100, y: 500 },
    { x: 100, y: 300 },
    { x: 80, y: 285 },
];
const STRAIGHT = [
    { x: 100, y: 500 },
    { x: 100, y: 300 },
];

describe('up a pipe', () => {
    it('goes from his feet on the ground until both hands are at its top', () => {
        const { length, at, top } = shinUp(STRAIGHT);
        // Its 200 px, less him with both arms up.
        expect(length).toBe(200 - 79);
        const [first, last] = [at(0), at(1)];
        expect(first.at.x).toBe(100);
        expect(first.at.y).toBeCloseTo(465);
        for (const foot of first.feet) {
            expect(foot.y).toBeCloseTo(500);
        }
        expect(top.at.x).toBe(100);
        expect(top.at.y).toBeCloseTo(300);
        expect(last.hands).toEqual(top.hands);
    });

    it('has a hand on it all the way, and what holds it stays there', () => {
        const { length, at } = shinUp(STRAIGHT);
        const count = Math.round(length);
        let before: readonly Point[] = at(0.2).hands;
        let still = 0;
        for (let step = Math.round(count * 0.2); step < count * 0.8; step++) {
            const { hands } = at(step / count);
            const isOn = hands.map(
                ({ y }, side) =>
                    Math.abs(y - (before[side]?.y ?? 0)) < 0.01 &&
                    Math.abs(hands[side as 0 | 1].x - 100) < 4,
            );
            still += isOn.some(Boolean) ? 1 : 0;
            before = hands;
        }
        expect(still).toBeGreaterThan(count * 0.6 - 6);
    });

    it('is no way at all on one no higher than he is', () => {
        const { length } = shinUp([
            { x: 0, y: 60 },
            { x: 0, y: 0 },
        ]);
        expect(length).toBe(1);
    });

    it.each([
        ['a straight one', STRAIGHT],
        ['one that bends', BENT],
        ['a point', [{ x: 5, y: 9 }]],
    ])('is as it is settled: %s', (_name, pipe) => {
        const { length, top, at } = shinUp(pipe);
        expect({ length, top, ...drawn(at, 24) }).toMatchSnapshot();
    });
});
