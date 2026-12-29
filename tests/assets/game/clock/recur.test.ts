import { describe, expect, it, vi } from 'vitest';
import { Clock } from '../../../../assets/game/clock/clock';
import { recur } from '../../../../assets/game/clock/recur';
import { pass } from './pass';

describe('what comes again and again', () => {
    it('comes after the first wait, then after each other, drawn each time', () => {
        const clock = new Clock();
        const callback = vi.fn();
        const waits = [2000, 3000];
        recur(
            clock,
            { first: () => 1000, every: () => waits.shift() ?? 9000 },
            callback,
        );

        for (const [ms, times] of [
            [1000, 1],
            [2000, 2],
            [3000, 3],
        ] as const) {
            pass(clock, ms - 1);
            expect(callback).toHaveBeenCalledTimes(times - 1);
            pass(clock, 1);
            expect(callback).toHaveBeenCalledTimes(times);
        }
    });

    it('comes once after a long absence', () => {
        const clock = new Clock({ maxStep: 1_000_000 });
        const callback = vi.fn();
        recur(clock, { first: () => 10, every: () => 10 }, callback);

        clock.tick(500);

        expect(callback).toHaveBeenCalledTimes(1);
        expect(clock.next()).toBe(510);
    });

    it('goes on after a time that fails', () => {
        const clock = new Clock();
        recur(clock, { first: () => 10, every: () => 20 }, () => {
            throw new Error('missed');
        });

        expect(() => {
            clock.tick(10);
        }).toThrow('missed');
        expect(clock.next()).toBe(30);
    });

    it('is ended before the first, between two and by itself', () => {
        const clock = new Clock();
        const end = recur(
            clock,
            { first: () => 10, every: () => 10 },
            () => undefined,
        );
        end();
        expect(clock.next()).toBeUndefined();

        const endLater = recur(
            clock,
            { first: () => 10, every: () => 10 },
            () => {
                endLater();
            },
        );
        clock.tick(10);
        expect(clock.next()).toBeUndefined();
    });
});
