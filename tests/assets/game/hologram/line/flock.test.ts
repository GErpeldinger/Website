import { beforeEach, describe, expect, it } from 'vitest';
import { Clock } from '../../../../../assets/game/clock/clock';
import { Flock } from '../../../../../assets/game/hologram/line/flock';
import type { Swallow } from '../../../../../assets/game/hologram/line/swallow';

const sky = { width: 1000, y: 200, metre: 100 };
let clock: Clock;
let rolls: number[];
let flock: Flock;
beforeEach(() => {
    clock = new Clock({ maxStep: 1e6 });
    rolls = [];
    flock = new Flock(clock, () => rolls.shift() ?? 0.5);
});
const now = (): Swallow[] => flock.at(clock.now(), sky);
// A flight, until its last bird is out.
const FLIGHT = 12_541;

describe('the flock', () => {
    it.each([
        [10, 0],
        [11, 5],
        [19, 5],
        [20, 9],
        [49, 9],
        [50, 16],
        [99, 16],
        [100, 26],
        [2000, 26],
    ])('has for %d visitors %d birds', (online, birds) => {
        flock.gather(online);
        expect(now()).toHaveLength(birds);
        expect(flock.isMoving).toBe(birds > 0);
    });

    it('crosses the sky from side to side, turning back twice', () => {
        rolls = Array<number>(15).fill(0.5);
        rolls[0] = 0;
        flock.gather(11);
        const seen: Swallow[] = [];
        for (let time = 0; time <= 11_000; time += 100) {
            const [first] = now();
            if (first) {
                seen.push(first);
            }
            clock.tick(100);
        }
        const xs = seen.map(({ x }) => x);
        expect(xs[0]).toBe(-68);
        expect(xs.at(-1)).toBeCloseTo(1068);
        expect(seen[0]).toMatchObject({
            y: 166,
            metre: 70,
            facing: 1,
            flies: true,
        });
        // A quarter of the way it is on its way back; half way, forward again and in the middle of the sky.
        expect(seen[27]).toMatchObject({ facing: -1 });
        expect(xs[55]).toBeCloseTo(500);
        expect(seen[55]).toMatchObject({ facing: 1 });
        expect(seen[55]?.y).toBeCloseTo(200);
        const turns = seen.filter(
            ({ facing }, i) => i > 0 && facing !== seen[i - 1]?.facing,
        );
        expect(turns).toHaveLength(4);
        // An eighth of the way: as far ahead as it goes.
        expect(xs[14]).toBeGreaterThan(-68 + 1136 * 0.12 + 135);
        expect(xs[14]).toBeLessThan(-68 + 1136 * 0.13 + 140);
        expect(Math.max(...seen.map(({ y }) => y))).toBeCloseTo(234, 0);
    });

    it('spreads its birds, each late and aside as the dice say', () => {
        rolls = [0, 0.5, 0.5, 1, 0.5, 0.5, 0, 1, 0, 0, 0, 1];
        flock.gather(11);
        // The late one comes on still.
        clock.tick(2640);
        expect(now()[1]?.facing).toBe(1);
        clock.tick(360);
        const [first, late, right, left] = now() as [
            Swallow,
            Swallow,
            Swallow,
            Swallow,
        ];
        const alone = flock.at(3000 - 0.14 * 11_000, sky)[0];
        expect(late.x).toBeCloseTo(alone?.x ?? 0);
        expect(late.y).toBeCloseTo(alone?.y ?? 0);
        expect(right.x - first.x).toBeCloseTo(34);
        expect(right.y - first.y).toBeCloseTo(-34);
        expect(left.x - first.x).toBeCloseTo(-34);
        expect(left.y - first.y).toBeCloseTo(34);
        // The first has turned back again, and not the late one yet.
        clock.tick(740);
        expect(now()[0]?.facing).toBe(1);
        expect(now()[1]?.facing).toBe(-1);
        expect(
            new Set(now().map(({ pose }) => pose.wings)).size,
        ).toBeGreaterThan(1);
    });

    it('comes back now and then, and there is nothing between', () => {
        flock.gather(11);
        clock.tick(FLIGHT - 2);
        expect(flock.isMoving).toBe(true);
        rolls = [0];
        clock.tick(2);
        expect(flock.isMoving).toBe(false);
        expect(now()).toEqual([]);
        clock.tick(23_999);
        expect(flock.isMoving).toBe(false);
        clock.tick(1);
        expect(now()).toHaveLength(5);
        expect(now()[0]?.x).toBeLessThan(0);

        rolls = Array<number>(1).fill(1);
        clock.tick(FLIGHT);
        clock.tick(44_999);
        expect(flock.isMoving).toBe(false);
        clock.tick(1);
        expect(flock.isMoving).toBe(true);
    });

    it('flies at once when it grows, once', () => {
        flock.gather(11);
        clock.tick(FLIGHT + 1000);
        flock.gather(12);
        expect(flock.isMoving).toBe(false);
        flock.gather(20);
        expect(now()).toHaveLength(9);
        clock.tick(FLIGHT);
        expect(flock.isMoving).toBe(false);
        clock.tick(24_000);
        // Not at the time of the first one.
        expect(flock.isMoving).toBe(false);
        clock.tick(10_500);
        expect(flock.isMoving).toBe(true);
    });

    it('goes on with its flight when it shrinks and grows on the way', () => {
        flock.gather(11);
        clock.tick(5000);
        const before = now();
        flock.gather(10);
        flock.gather(20);
        expect(now()).toEqual(before);
        clock.tick(FLIGHT - 5000);
        expect(flock.isMoving).toBe(false);
        // The next one has them all.
        clock.tick(34_500);
        expect(now()).toHaveLength(9);
    });

    it('waits for nothing more once it has no bird, until it grows again', () => {
        flock.gather(11);
        clock.tick(FLIGHT);
        flock.gather(10);
        clock.tick(34_500);
        expect(flock.isMoving).toBe(false);
        expect(clock.next()).toBeUndefined();
        flock.gather(11);
        expect(now()).toHaveLength(5);
    });

    it('ends its flight when it is smaller, and comes back as it is then', () => {
        flock.gather(20);
        flock.gather(11);
        expect(now()).toHaveLength(9);
        clock.tick(FLIGHT);
        clock.tick(34_500);
        expect(now()).toHaveLength(5);
        flock.gather(3);
        clock.tick(FLIGHT);
        clock.tick(34_500);
        expect(flock.isMoving).toBe(false);
        flock.gather(11);
        expect(flock.isMoving).toBe(true);
    });

    it('goes with the picture', () => {
        flock.clear();
        flock.gather(11);
        flock.clear();
        expect(flock.isMoving).toBe(false);
        expect(clock.next()).toBeUndefined();
        flock.gather(11);
        expect(flock.isMoving).toBe(true);
    });
});
