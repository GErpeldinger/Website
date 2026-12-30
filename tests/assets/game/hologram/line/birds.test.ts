import { beforeEach, describe, expect, it } from 'vitest';
import { Clock } from '../../../../../assets/game/clock/clock';
import { Birds, wingsAt } from '../../../../../assets/game/hologram/line/birds';
import { diceOf } from '../../../../../assets/game/projection/dice';
import type { Swallow } from '../../../../../assets/game/hologram/line/swallow';

const seats = [800, 700, 600].map((x) => ({ x, y: 300, metre: 100 }));
let birds: Birds;
let clock: Clock;
let rolls: number[];
beforeEach(() => {
    rolls = [];
    clock = new Clock({ maxStep: 1e6 });
    birds = new Birds([3, 2, 1], clock, () => rolls.shift() ?? 0.5);
});
// The rolls of one that comes: ten for its look and its temper, then its side and how high.
const comes = (side: number, high: number): number[] => [
    ...Array<number>(10).fill(0.5),
    side,
    high,
];
const [LEFT, RIGHT] = [0.49, 0.5];
const at = (now: number): Swallow[] => {
    clock.tick(now - clock.now());
    return birds.at(seats, 1000);
};
const gather = (count: number, now = 0, calm = false): void => {
    clock.tick(now - clock.now());
    birds.gather(count, calm);
};
const moves = (now: number): boolean => {
    clock.tick(now - clock.now());
    return birds.isMoving;
};
const taken = (): number[] => birds.here.map(({ seat }) => seat);
const sitting = (i: number): object => ({ ...seats[i], flies: false });

describe('the birds of the wire', () => {
    it('are one for each visitor, as long as there are seats', () => {
        expect(at(0)).toEqual([]);
        gather(2);
        expect(taken()).toEqual([0, 1]);
        gather(60);
        expect(taken()).toEqual([0, 1, 2]);
        gather(60);
        expect(taken()).toEqual([0, 1, 2]);
    });

    it('come one after the other, and sit', () => {
        gather(2);
        expect(moves(0)).toBe(true);
        expect(at(1899)[0]?.pose.wings).toBeDefined();
        const [first, second] = at(1900);
        expect(first).toMatchObject(sitting(0));
        expect(first?.pose.wings).toBeUndefined();
        expect(second?.pose.wings).toBeDefined();
        expect(moves(2159)).toBe(true);
        expect(at(2160)[1]).toMatchObject(sitting(1));
        expect(moves(2160)).toBe(false);
    });

    it('come from out of the page, by the side and from as high as the dice say', () => {
        rolls = [...comes(LEFT, 0), ...comes(RIGHT, 1)];
        gather(2);
        expect(at(0)).toMatchObject([
            { x: -40, y: 240, metre: 100, facing: 1, flies: true },
            { x: 1040, y: 150, metre: 100, facing: -1, flies: true },
        ]);
        // The second has not left yet.
        expect(at(260)[1]?.x).toBe(1040);
        expect(at(261)[1]?.x).toBeLessThan(1040);
    });

    it('slow down as they come near, in bounds', () => {
        rolls = comes(LEFT, 0);
        gather(1);
        const [sixth] = at(1900 / 6);
        expect(sixth?.y).toBeCloseTo(300 - 74 * (5 / 6) ** 2);
        const [half] = at(950);
        // Three quarters of the way are behind it.
        expect(half?.x).toBeCloseTo(800 - 840 / 4);
        // At the bottom of its second bound.
        expect(half?.y).toBeCloseTo(300 - 60 / 4 + 14 / 4);
        expect(half?.pose.wings).toBe(wingsAt(950, 0));
        // Upright for the end of it.
        expect(at(1662)[0]?.flies).toBe(true);
        expect(at(1662.5)[0]?.flies).toBe(false);
    });

    it('leave the last first, the way they came', () => {
        rolls = [...comes(LEFT, 0), ...comes(LEFT, 0), ...comes(RIGHT, 0)];
        gather(3);
        gather(1, 5000);
        expect(taken()).toEqual([0]);
        expect(at(5000)).toHaveLength(3);
        expect(at(5000)[2]).toMatchObject(sitting(2));
        // The second waits a little before it follows.
        expect(at(5260)[1]?.pose.wings).toBeUndefined();
        expect(at(5261)[1]).toMatchObject({ facing: -1 });
        expect(at(5950)[2]).toMatchObject({ x: 600 + 440 / 4, facing: 1 });
        // It comes over the wire as it bounds away, too.
        expect(at(5950)[2]?.y).toBeCloseTo(300 - 60 / 4 + 14 / 4);
        expect(at(6899)).toHaveLength(3);
        expect(at(6900)).toHaveLength(2);
        expect(moves(7159)).toBe(true);
        expect(at(7160)).toHaveLength(1);
        expect(at(7160)[0]).toMatchObject(sitting(0));
        expect(moves(7160)).toBe(false);
    });

    it('turn back from where they are when they are no longer wanted', () => {
        rolls = comes(LEFT, 0);
        gather(1);
        const [before] = at(475);
        gather(0, 475);
        const [after] = at(475);
        expect(after?.x).toBeCloseTo(before?.x ?? 0);
        expect(after).toMatchObject({ facing: -1 });
        expect(at(949)).toHaveLength(1);
        expect(at(950)).toEqual([]);
    });

    it('leave their side at once when they join others', () => {
        gather(2);
        rolls = comes(LEFT, 0);
        gather(3, 5000);
        expect(at(5000)[2]?.x).toBe(-40);
        expect(at(5001)[2]?.x).toBeGreaterThan(-40);
    });

    it('differ from each other, and keep their look as they fly and sit', () => {
        gather(3);
        const flying = at(1).map(({ look }) => look);
        expect(new Set(flying.map(({ posture }) => posture)).size).toBe(3);
        const settled = at(5000);
        expect(settled.map(({ look }) => look)).toEqual(flying);
        expect(settled.map(({ pose }) => pose)).toEqual(
            flying.map(({ pose }) => pose),
        );
        expect(settled.map(({ facing }) => facing)).toEqual(
            flying.map(({ facing }) => facing),
        );
    });

    it('take the seats that others leave', () => {
        gather(2);
        gather(1, 5000);
        gather(2, 5100);
        expect(taken()).toEqual([0, 1]);
        expect(at(5100)).toHaveLength(3);
        gather(2, 7100);
        expect(at(7100)).toHaveLength(2);
    });

    it('are there and gone at once under reduced motion, and hold still', () => {
        gather(2, 100, true);
        expect(at(100)).toMatchObject([sitting(0), sitting(1)]);
        expect(moves(100)).toBe(false);
        expect(clock.next()).toBeUndefined();
        gather(1, 200, true);
        expect(at(200)).toHaveLength(1);
    });

    it('go with the picture, and none sits where there is no seat', () => {
        gather(3);
        clock.tick(5000);
        expect(birds.at(seats.slice(0, 1), 1000)).toHaveLength(1);
        birds.clear();
        expect(at(5000)).toEqual([]);
        expect(taken()).toEqual([]);
        expect(clock.next()).toBeUndefined();
    });
});

describe('the birds of the wire at rest', () => {
    it('move a little, one at a time, every now and then', () => {
        gather(3);
        // The next one is due after 14 s with these dice.
        expect(moves(13_999)).toBe(false);
        clock.tick(1);
        // The second of the three steps aside, for 750 ms.
        expect(moves(14_100)).toBe(true);
        const [first, second, third] = at(14_100);
        expect(second?.pose.lift).toBeGreaterThan(0);
        expect([first?.pose, third?.pose]).toEqual([
            first?.look.pose,
            third?.look.pose,
        ]);
        expect(moves(14_750)).toBe(false);
        expect(moves(27_999)).toBe(false);
        clock.tick(1);
        expect(moves(28_100)).toBe(true);
    });

    it('wait once, however often they are counted', () => {
        gather(1);
        gather(2, 5000);
        clock.tick(9000);
        expect(clock.next()).toBe(28_000);
    });

    it('do nothing on their way, nor while they do something', () => {
        // The next one is due after 8 s.
        rolls = [...comes(LEFT, 0), 0];
        gather(1);
        rolls = [];
        gather(2, 7000);
        gather(1, 7999);
        clock.tick(1);
        expect(at(8100)[0]?.pose.lift).toBeGreaterThan(0);

        birds.clear();
        gather(1, 20_000);
        gather(1, 33_990);
        birds.jolt(() => 0);
        expect(at(34_000)).toHaveLength(1);
        // Of one alone, 0.5 is a bristle: no step over it.
        const { ahead } = at(40_000)[0]?.pose ?? {};
        expect(ahead).toBe(0);
    });

    it('wake nothing once they have all left', () => {
        gather(1);
        gather(0, 5000);
        at(7000);
        clock.tick(7000);
        expect(clock.next()).toBeUndefined();
        gather(0, 15_000);
        expect(clock.next()).toBeUndefined();
        gather(1, 16_000);
        expect(clock.next()).toBe(30_000);
    });
});

describe('a jolt under the birds of the wire', () => {
    it('moves each as it passes, and no two neighbours alike', () => {
        gather(3);
        clock.tick(5000);
        // Each likes it by the same dice: a bristle, then what is left.
        birds.jolt((seat) => seat * 1000);
        expect(birds.isMoving).toBe(true);
        const poses = [0, 1, 2].map((seat) =>
            JSON.stringify({
                ...at(5000 + seat * 1000 + 250)[seat]?.pose,
                head: 0,
            }),
        );
        expect(new Set(poses).size).toBe(3);
        const reacted = birds.here.map(({ temper }) => temper.reacted);
        expect(reacted[0]).not.toBe(reacted[1]);
        expect(reacted[1]).not.toBe(reacted[2]);
    });

    it('goes by who sits beside whom, not by who came first', () => {
        // The third to come sits between the first two.
        birds = new Birds([1, 3, 2], clock, () => rolls.shift() ?? 0.5);
        gather(3);
        clock.tick(5000);
        birds.jolt(() => 0);
        const [left, right, middle] = birds.here.map(
            ({ temper }) => temper.reacted,
        );
        expect(middle).not.toBe(left);
        expect(middle).not.toBe(right);
        expect(left).toBe('bristle');
    });

    it('makes no two neighbours alike, one that still feels the last one included', () => {
        birds = new Birds([3, 2, 1], clock, diceOf('neighbours'));
        gather(3);
        clock.tick(5000);
        for (let i = 0; i < 200; i += 1) {
            birds.jolt(() => 0);
            const [first, middle, last] = birds.here.map(
                ({ temper }) => temper.reacted,
            );
            expect(middle).not.toBe(first);
            expect(middle).not.toBe(last);
            clock.tick(450);
        }
    });

    it('leaves alone those in the air as it passes', () => {
        gather(1, 3000);
        clock.tick(1000);
        birds.jolt(() => 899);
        expect(birds.here[0]?.temper.reacted).toBeUndefined();
        birds.jolt(() => 900);
        expect(birds.here[0]?.temper.reacted).toBeDefined();
    });
});

describe('the wings', () => {
    it('beat quickly, each bird in its time, and rest on a glide', () => {
        expect(wingsAt(0, 0)).toBe(0);
        expect(wingsAt(38, 0)).toBeCloseTo(Math.sin(1));
        expect(wingsAt(-38, 0)).toBeCloseTo(-Math.sin(1));
        expect(wingsAt(38, -0.5)).toBeCloseTo(Math.sin(0.5));
        expect(wingsAt(340, 0)).toBe(0.25);
        expect(wingsAt(0, 1)).toBe(0.25);
        expect(wingsAt(340 * Math.PI, 0)).not.toBe(0.25);
    });
});
