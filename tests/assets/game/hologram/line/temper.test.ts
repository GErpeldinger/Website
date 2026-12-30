import { beforeEach, describe, expect, it } from 'vitest';
import { REACTIONS, STEP } from '../../../../../assets/game/hologram/line/acts';
import { PLAIN } from '../../../../../assets/game/hologram/line/looks';
import { AT_EASE } from '../../../../../assets/game/hologram/line/pose';
import { Temper } from '../../../../../assets/game/hologram/line/temper';
import { diceOf } from '../../../../../assets/game/projection/dice';

let rolls: number[];
beforeEach(() => {
    rolls = [];
});
// Its favourite is the one the first roll says: a flutter with 0.2.
const temper = (favourite = 0.99): Temper => {
    rolls.push(favourite);
    return new Temper(PLAIN, () => rolls.shift() ?? 0.5);
};

describe('a swallow that leaves', () => {
    it('does what it does until then, and nothing of it after', () => {
        const bird = temper();
        bird.feel(0, []);
        const rest = bird.pose(0);
        bird.leave(300);
        expect(bird.pose(299)).not.toEqual(rest);
        expect(bird.isBusy(299)).toBe(true);
        expect(bird.isBusy(300)).toBe(false);
        expect(bird.pose(300)).toEqual(PLAIN.pose);
        expect(bird.pose(600)).toEqual(PLAIN.pose);
    });

    it('starts nothing that it was to do later, and feels the next jolt', () => {
        const bird = temper();
        bird.feel(500, []);
        bird.leave(100);
        expect(bird.isBusy(100)).toBe(false);
        expect(bird.pose(700)).toEqual(PLAIN.pose);
        bird.feel(700, []);
        expect(bird.isBusy(700)).toBe(true);
    });

    it('stops no later for leaving later', () => {
        const bird = temper();
        bird.feel(0, []);
        bird.leave(200);
        bird.leave(400);
        expect(bird.isBusy(300)).toBe(false);
        bird.feel(1000, []);
        const before = bird.isBusy(1500);
        bird.leave(1_000_000);
        expect(bird.isBusy(1500)).toBe(before);
        expect(bird.isBusy(900_000)).toBe(false);
    });
});

describe('what a jolt does to a swallow', () => {
    it.each([
        // Of 100, and 21 more for the shrug it likes best.
        [0, 'hop'],
        [29.9 / 121, 'hop'],
        [30.1 / 121, 'flutter'],
        [53.9 / 121, 'flutter'],
        [54.1 / 121, 'bristle'],
        [75.9 / 121, 'bristle'],
        [76.1 / 121, 'swing'],
        [85.9 / 121, 'swing'],
        [86.1 / 121, 'shrug'],
        [1, 'hop'],
    ])('is by the dice, %d being a %s', (roll, act) => {
        const bird = temper();
        rolls = [roll];
        bird.feel(0, []);
        expect(bird.reacted).toBe(act);
    });

    it('is more often what it likes best', () => {
        const bird = temper(0);
        rolls = [74 / 145];
        bird.feel(0, []);
        expect(bird.reacted).toBe('hop');
    });

    it('is never what its neighbours do, nor what it did last', () => {
        const dice = diceOf('jolts');
        const three = [0, 1, 2].map(() => new Temper(PLAIN, dice));
        const seen = new Set<string | undefined>();
        for (let time = 0; time < 300_000; time += 3000) {
            const [left, bird, right] = three;
            const before = bird?.reacted;
            for (const [i, each] of three.entries()) {
                each.feel(time, [three[i - 1], three[i + 1]]);
            }
            expect(bird?.reacted).not.toBe(before);
            expect(bird?.reacted).not.toBe(left?.reacted);
            expect(bird?.reacted).not.toBe(right?.reacted);
            seen.add(bird?.reacted);
        }
        expect(seen.size).toBe(REACTIONS.length);
    });

    it('begins as the jolt passes, a little late, and lasts its time', () => {
        const bird = temper();
        // A hop, 80 ms late, of 360 ms.
        rolls = [0, 0.5];
        bird.feel(1000, []);
        expect(bird.isBusy(0)).toBe(true);
        expect(bird.pose(1079)).toEqual(AT_EASE);
        expect(bird.pose(1080 + 180).lift).toBeCloseTo(0.3);
        expect(bird.isBusy(1439)).toBe(true);
        expect(bird.pose(1439)).not.toEqual(AT_EASE);
        expect(bird.isBusy(1440)).toBe(false);
        expect(bird.pose(1440)).toEqual(AT_EASE);
    });

    it('is more or less of it, to one side or the other', () => {
        const flutter = (much: number, side: number): Temper => {
            const bird = temper();
            rolls = [40 / 121, 0, 0, much, side];
            bird.feel(0, []);
            return bird;
        };
        const least = flutter(0, 0.49).pose(425);
        expect(least.lift).toBeCloseTo(0.85 * 0.7);
        expect(least.ahead).toBeCloseTo(0.3);
        const most = flutter(1, 0.5).pose(425);
        expect(most.lift).toBeCloseTo(0.85 * 1.3);
        expect(most.ahead).toBeCloseTo(-0.3);
    });

    it('ends before it feels another', () => {
        const bird = temper();
        rolls = [0, 0];
        bird.feel(0, []);
        // It ends at 360.
        bird.feel(359, []);
        expect(bird.reacted).toBe('hop');
        bird.feel(360, []);
        expect(bird.reacted).not.toBe('hop');
    });
});

describe('what a swallow does by itself', () => {
    it.each([
        [0, 'head', 0.25 * 2000],
        [0.25, 'nod', 0.5 * 1900],
        [0.5, 'lift', (1 / 6) * 750],
        [0.75, 'fluff', 0.5 * 700],
    ] as const)('is by the dice, %d changing its %s', (roll, what, time) => {
        const bird = temper();
        rolls = [roll];
        bird.pass(0);
        expect(bird.pose(time)[what]).not.toBeCloseTo(AT_EASE[what]);
        expect(bird.isBusy(time)).toBe(true);
        // None but a step moves it for good.
        expect(Math.abs(bird.pose(5000).ahead)).toBe(roll === 0.5 ? STEP : 0);
    });

    it('leaves it a step aside, then back', () => {
        const bird = temper();
        const step = (now: number, side: number): number => {
            rolls = [0.5, 0, 0, side];
            const before = bird.pose(now).ahead;
            bird.pass(now);
            // From where it is.
            expect(bird.pose(now).ahead).toBeCloseTo(before);
            return bird.pose(now + 5000).ahead;
        };
        expect(step(0, 0)).toBeCloseTo(STEP);
        expect(step(10_000, 0)).toBe(0);
        expect(step(20_000, 0.9)).toBeCloseTo(-STEP);
        expect(step(30_000, 0.9)).toBe(0);
        expect(step(40_000, 0)).toBeCloseTo(STEP);
    });

    it('gives way to a jolt', () => {
        const bird = temper();
        // It preens for 1900 ms.
        rolls = [0.25];
        bird.pass(0);
        rolls = [0, 0];
        bird.feel(500, []);
        expect(bird.pose(499).lift).toBe(0);
        expect(bird.pose(680).lift).toBeCloseTo(0.3);
        expect(bird.pose(680).nod).toBe(0);
        expect(bird.pose(900).nod).toBeGreaterThan(0);
    });
});
