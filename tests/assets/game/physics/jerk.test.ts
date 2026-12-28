import { describe, expect, it } from 'vitest';
import { Jerk } from '../../../../assets/game/physics/jerk';

// How fast it says a pointer goes, at `speed` px a step but only said every `every` steps, once it is
// over 60 px away.
const seen = (speed: number, every: number, still = 0): number => {
    const jerk = new Jerk();
    for (let step = 0; step < still; step++) {
        jerk.at(0);
    }
    for (let step = 1; ; step++) {
        const pull = step % every === 0 ? step * speed : undefined;
        const at = jerk.at(pull ?? Math.floor(step / every) * every * speed);
        if (pull !== undefined && pull > 60) {
            return at;
        }
    }
};

describe('how fast the visitor pulls', () => {
    it.each([1, 2, 3])(
        'is the same however many steps a frame takes (%i)',
        (every) => {
            for (const speed of [4, 10, 14, 17, 18, 20, 30]) {
                expect(seen(speed, every), String(speed)).toBeCloseTo(speed, 9);
                expect(seen(speed, every, 40), String(speed)).toBeCloseTo(
                    speed,
                    9,
                );
            }
        },
    );

    it('is the same when a frame takes one step, then two', () => {
        const jerk = new Jerk();
        const pulls = [21, 21, 42, 63, 63, 84];
        expect(jerk.at(pulls[0] ?? 0)).toBe(7);
        jerk.at(21);
        jerk.at(42);
        expect(jerk.at(63)).toBe(14);
        jerk.at(63);
        expect(jerk.at(84)).toBe(14);
    });

    it('is over three steps for a single move, whose time nobody knows', () => {
        expect(new Jerk().at(63)).toBe(21);
    });

    it('starts again after a rest of more than 6 steps, not before', () => {
        const after = (rest: number): number => {
            const jerk = new Jerk();
            jerk.at(10);
            for (let step = 1; step < rest; step++) {
                expect(jerk.at(10)).toBe(0);
            }
            return jerk.at(70);
        };
        expect(after(7)).toBe(20);
        expect(after(6)).toBe(10);
    });
});
