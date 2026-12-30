import { beforeEach, describe, expect, it } from 'vitest';
import { Clock } from '../../../../../assets/game/clock/clock';
import { Birds, wingsAt } from '../../../../../assets/game/hologram/line/birds';
import { diceOf } from '../../../../../assets/game/projection/dice';
import type { Seat } from '../../../../../assets/game/hologram/line/trips';
import type { Swallow } from '../../../../../assets/game/hologram/line/swallow';

const seats = [800, 700, 600].map((x) => ({ x, y: 300, metre: 100 }));
const places = {
    width: 1000,
    seats,
    perches: [
        { x: 900, y: 500, metre: 80 },
        undefined,
        { x: 100, y: 500, metre: 80 },
    ],
    beyond: [{ x: 500, y: 350, metre: 4 }],
};
let birds: Birds;
let clock: Clock;
let rolls: number[];
let feared: (perch: Seat) => boolean;
// On those seats from left to right.
const birdsOn = (row: number[], random: () => number): Birds => {
    const made = new Birds({
        seats: row,
        clock,
        random,
        isFeared: (perch): boolean => feared(perch),
    });
    made.place(places);
    return made;
};
beforeEach(() => {
    rolls = [];
    feared = (): boolean => false;
    clock = new Clock({ maxStep: 1e6 });
    birds = birdsOn([3, 2, 1], () => rolls.shift() ?? 0.5);
});
// As frames do: what a timer starts has its own timers then.
const until = (now: number): void => {
    while (clock.now() < now) {
        clock.tick(Math.min(10, now - clock.now()));
    }
};
const pass = (ms: number): void => {
    until(clock.now() + ms);
};
// The rolls of one that comes: ten for its look and its temper, then its side and how high.
const comes = (side: number, high: number): number[] => [
    ...Array<number>(10).fill(0.5),
    side,
    high,
];
const [LEFT, RIGHT] = [0.49, 0.5];
const at = (now: number): Swallow[] => {
    until(now);
    return birds.at();
};
const gather = (count: number, now = 0, calm = false): void => {
    until(now);
    birds.gather(count, calm);
};
const moves = (now: number): boolean => {
    until(now);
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
        ]);
        // The second has not left yet.
        expect(at(259)).toHaveLength(1);
        expect(at(260)[1]).toMatchObject({
            x: 1040,
            y: 150,
            metre: 100,
            facing: -1,
            flies: true,
        });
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
        expect(at(5259)[1]?.pose.wings).toBeUndefined();
        expect(at(5260)[1]?.pose.wings).toBeDefined();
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
        // As slowly at first as any that leaves.
        expect(at(485)[0]?.x).toBeCloseTo(before?.x ?? 0, 0);
        expect(at(2374)).toHaveLength(1);
        expect(at(2375)).toEqual([]);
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
        const flying = at(600).map(({ look }) => look);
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
        birds.place({ ...places, seats: seats.slice(0, 1) });
        expect(at(100)).toHaveLength(1);
        expect(at(5000)).toHaveLength(1);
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
        pass(1);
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
        pass(1);
        expect(moves(28_100)).toBe(true);
    });

    it('wait once, however often they are counted', () => {
        gather(1);
        gather(2, 5000);
        pass(9000);
        expect(clock.next()).toBe(28_000);
    });

    it('do nothing on their way, nor while they do something', () => {
        // The next one is due after 8 s.
        rolls = [...comes(LEFT, 0), 0];
        gather(1);
        rolls = [];
        gather(2, 7000);
        gather(1, 7999);
        pass(1);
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
        pass(7000);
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
        pass(5000);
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
        birds = birdsOn([1, 3, 2], () => rolls.shift() ?? 0.5);
        gather(3);
        pass(5000);
        birds.jolt(() => 0);
        const [left, right, middle] = birds.here.map(
            ({ temper }) => temper.reacted,
        );
        expect(middle).not.toBe(left);
        expect(middle).not.toBe(right);
        expect(left).toBe('bristle');
    });

    it('makes no two neighbours alike, one that still feels the last one included', () => {
        birds = birdsOn([3, 2, 1], diceOf('neighbours'));
        gather(3);
        pass(5000);
        for (let i = 0; i < 200; i += 1) {
            birds.jolt(() => 0);
            const [first, middle, last] = birds.here.map(
                ({ temper }) => temper.reacted,
            );
            expect(middle).not.toBe(first);
            expect(middle).not.toBe(last);
            // Three close to each other at most, or they leave.
            pass(i % 3 === 2 ? 3600 : 450);
        }
    });

    it('leaves alone those in the air as it passes', () => {
        gather(1, 3000);
        pass(1000);
        birds.jolt(() => 899);
        expect(birds.here[0]?.temper.reacted).toBeUndefined();
        birds.jolt(() => 900);
        expect(birds.here[0]?.temper.reacted).toBeDefined();
    });
});

describe('the birds of the wire in a storm', () => {
    // Of the two perches, one is near the right of the wire, the other far to the left.
    const [near, , left] = places.perches;
    // Four jolts at once: they leave 450 ms later, for 1500 ms, or 3700 ms to go over the forest.
    const storm = (now = 5000): void => {
        until(now);
        for (let i = 0; i < 4; i += 1) {
            birds.jolt(() => 0);
        }
    };
    const goals = (): string[] => birds.here.map(({ trip }) => trip.to.at);
    const xs = (now: number): number[] => at(now).map(({ x }) => Math.round(x));

    it('leave the wire, for the nearest perches while there are, then over the forest', () => {
        gather(3);
        storm();
        expect(xs(5450)).toEqual([800, 700, 600]);
        expect(at(5451).every(({ pose }) => pose.wings !== undefined)).toBe(
            true,
        );
        expect(at(6949)[0]?.pose.wings).toBeDefined();
        const [first, second, third] = at(6950);
        expect(first).toMatchObject({ ...near, flies: false });
        expect(second).toMatchObject({ ...left, flies: false });
        expect(third?.metre).toBeLessThan(50);
        expect(at(9149)).toHaveLength(3);
        // It is there, and not seen.
        expect(at(9150)).toHaveLength(2);
        expect(birds.here).toHaveLength(3);
        expect(birds.isMoving).toBe(false);
    });

    it('leave as the jolt passes under each, each a little late', () => {
        gather(3);
        pass(5000);
        birds.jolt(() => 0);
        birds.jolt(() => 0);
        birds.jolt(() => 0);
        // Who comes before whom, then which perches, then how late and how long.
        rolls = [0.5, 0.5, 0.5, 0.1, 0.9, 0.1, 0, 0.5, 0.5, 1, 0.5, 0.5];
        birds.jolt((seat) => seat * 1000);
        const since = birds.here.map(({ trip }) => trip.since - 5000);
        expect(since.toSorted((a, b) => a - b)).toEqual(since);
        expect(since[1]).toBeGreaterThanOrEqual(1000);
        expect(since[2]).toBeGreaterThanOrEqual(2000);
        expect(since[2]).toBeLessThanOrEqual(2900);
    });

    it('go to other perches each time, whoever comes first', () => {
        const goal = (first: number, second: number): string => {
            birds.clear();
            gather(2, clock.now());
            pass(5000);
            for (let i = 0; i < 3; i += 1) {
                birds.jolt(() => 0);
            }
            // The two free perches are drawn, then who chooses first.
            rolls = [0.5, 0.5, first, second];
            birds.jolt(() => 0);
            return JSON.stringify(birds.here.map(({ trip }) => trip.to));
        };
        expect(goal(0.1, 0.9)).toBe(
            '[{"at":"perch","perch":0},{"at":"perch","perch":2}]',
        );
        expect(goal(0.9, 0.1)).toBe(
            '[{"at":"perch","perch":2},{"at":"perch","perch":0}]',
        );
    });

    it('are six on the perches at most', () => {
        const row = Array.from({ length: 10 }, (_, i) => i);
        birds = birdsOn(row, () => 0.5);
        const spots = row.map((x) => ({ x: x * 90, y: 500, metre: 80 }));
        birds.place({ ...places, seats: spots, perches: spots });
        gather(10);
        storm();
        expect(goals().filter((at) => at === 'perch')).toHaveLength(6);
        expect(goals().filter((at) => at === 'beyond')).toHaveLength(4);
        // Nor for one who comes then.
        gather(9);
        gather(10);
        expect(goals().filter((at) => at === 'perch')).toHaveLength(6);
        birds.scare();
        gather(9, 6000);
        gather(10, 6000);
        expect(goals().filter((at) => at === 'perch')).toHaveLength(1);
    });

    it('take the nearest perch, however the dice put them', () => {
        const perches = [
            { x: 800, y: 700, metre: 80 },
            { x: 300, y: 300, metre: 80 },
        ];
        birds.place({ ...places, perches });
        for (const first of [0.1, 0.9]) {
            birds.clear();
            gather(1, clock.now());
            pass(5000);
            for (let i = 0; i < 3; i += 1) {
                birds.jolt(() => 0);
            }
            rolls = [first, 0.5];
            birds.jolt(() => 0);
            expect(birds.here[0]?.trip.to).toEqual({ at: 'perch', perch: 0 });
        }
    });

    it('fly off to several places over the forest', () => {
        const beyond = [0, 1].map((x) => ({ x, y: 350, metre: 4 }));
        birds.place({ ...places, beyond });
        gather(1);
        storm();
        rolls = [0.9];
        birds.scare();
        expect(birds.here[0]?.trip.to).toEqual({ at: 'beyond', way: 1 });
    });

    it('come back once the wire is quiet, one alone first, then the others', () => {
        gather(3);
        storm();
        expect(xs(11_000)).toEqual([900, 100]);
        expect(goals()).toEqual(['wire', 'perch', 'beyond']);
        // The first is there after 1500 ms, and sits alone for as long.
        expect(xs(12_500)).toEqual([800, 100]);
        expect(goals()).toEqual(['wire', 'perch', 'beyond']);
        at(13_999);
        expect(goals()).toEqual(['wire', 'perch', 'beyond']);
        at(14_000);
        expect(goals()).toEqual(['wire', 'wire', 'wire']);
        // The third waits for 675 ms more, and comes from far.
        expect(xs(14_670)).toHaveLength(2);
        expect(xs(14_680)).toHaveLength(3);
        expect(xs(15_510)[1]).toBe(700);
        expect(xs(18_400)).toEqual([800, 700, 600]);
        expect(birds.isMoving).toBe(false);
    });

    it('come back in an order of its own', () => {
        gather(3);
        storm();
        pass(5900);
        // The last of them is the first to try.
        rolls = [0.9, 0.5, 0.1];
        pass(100);
        expect(goals()).toEqual(['perch', 'perch', 'wire']);
    });

    it('leave it again at the first jolt while one is alone there', () => {
        gather(2);
        storm();
        pass(8000);
        expect(goals()).toEqual(['wire', 'perch']);
        birds.jolt(() => 0);
        expect(goals()).toEqual(['perch', 'perch']);
        pass(5999);
        expect(goals()).toEqual(['perch', 'perch']);
        pass(1);
        expect(goals()).toEqual(['wire', 'perch']);
    });

    it('leave from the air those who were coming', () => {
        rolls = comes(LEFT, 0);
        gather(1);
        const [before] = at(950);
        storm(950);
        const [after] = at(950);
        expect(after?.x).toBeCloseTo(before?.x ?? 0);
        expect(at(951)[0]?.x).not.toBe(before?.x);
        // It takes the time of any flight that starts in the air.
        expect(at(2849)[0]?.flies).toBe(false);
        expect(at(2850)[0]).toMatchObject({ ...near, flies: false });
    });

    it('feel nothing of a jolt where they are', () => {
        gather(1);
        storm(9000);
        const reacted = birds.here[0]?.temper.reacted;
        expect(reacted).toBeDefined();
        pass(4000);
        birds.jolt(() => 0);
        expect(birds.here[0]?.temper.reacted).toBe(reacted);
        expect(birds.isMoving).toBe(false);
    });

    it('are joined by those who come meanwhile, on a perch or out of sight', () => {
        gather(1);
        storm();
        rolls = comes(LEFT, 0);
        gather(3, 9000);
        expect(goals()).toEqual(['perch', 'perch', 'beyond']);
        // From its side to its perch.
        expect(xs(9000)).toEqual([900, -40]);
        expect(xs(10_900)).toEqual([900, 100]);
        expect(birds.isMoving).toBe(false);
    });

    it('go for good from where they are', () => {
        gather(3);
        storm();
        expect(at(9150)).toHaveLength(2);
        // Nobody sees the third one go: it takes no time.
        gather(2, 9200);
        expect(birds.isMoving).toBe(false);
        gather(1, 9200);
        expect(at(9200)).toHaveLength(2);
        expect(at(11_099)).toHaveLength(2);
        // The one that is left is on its way back by now.
        expect(at(11_100)).toHaveLength(1);
    });

    it('are lost to sight when the page takes their perch', () => {
        gather(2);
        storm();
        pass(3000);
        birds.place({ ...places, perches: [near, undefined, undefined] });
        expect(goals()).toEqual(['perch', 'beyond']);
        expect(xs(8000)).toEqual([900]);
        expect(birds.isMoving).toBe(false);
        expect(xs(18_000)).toEqual([800, 700]);
    });

    it('fly far away from their perches when the picture shakes', () => {
        gather(3);
        storm();
        pass(4500);
        birds.scare();
        expect(goals()).toEqual(['beyond', 'beyond', 'beyond']);
        // 130 ms later.
        expect(xs(9630)).toEqual([900, 100]);
        expect(xs(9631)).toHaveLength(2);
        expect(at(9700)[0]?.pose.wings).toBeDefined();
        // None on the wire.
        birds.clear();
        gather(1, 20_000);
        birds.scare();
        expect(goals()).toEqual(['wire']);
    });

    it('leave a perch that someone comes near, for another or far away', () => {
        gather(1);
        storm();
        pass(3000);
        expect(goals()).toEqual(['perch']);
        feared = ({ x }): boolean => x === 900;
        pass(400);
        expect(birds.here[0]?.trip.to).toEqual({ at: 'perch', perch: 2 });
        pass(2000);
        feared = (): boolean => true;
        pass(400);
        expect(goals()).toEqual(['beyond']);
    });

    // Six on perches and none in the forest, the wire quiet since 14 s: all but one wait for their turn.
    const recalled = (): void => {
        const row = Array.from({ length: 6 }, (_, i) => i);
        birds = birdsOn(row, () => 0.5);
        const spots = row.map((x) => ({ x: x * 90, y: 500, metre: 80 }));
        const wire = spots.map((spot) => ({ ...spot, y: 300 }));
        birds.place({ ...places, seats: wire, perches: spots });
        gather(6);
        storm();
        until(14_000);
        expect(goals()).toEqual(Array(6).fill('wire'));
    };
    const waiting = (): number =>
        birds.here.filter(({ trip }) => trip.since > clock.now()).length;

    it('go back to the wire at once when it shakes as they wait for their turn', () => {
        recalled();
        expect(waiting()).toBe(4);
        birds.scare();
        expect(goals()).toEqual(Array(6).fill('wire'));
        pass(120);
        expect(waiting()).toBe(4);
        pass(10);
        expect(waiting()).toBe(0);
        pass(1500);
        expect(at(clock.now()).map(({ y }) => y)).toEqual(Array(6).fill(300));
        expect(birds.isMoving).toBe(false);
    });

    it('come in their turn from elsewhere, whatever shakes', () => {
        gather(3);
        const turns = (): number[] => birds.here.map(({ trip }) => trip.since);
        birds.scare();
        expect(turns()).toEqual([0, 260, 520]);
    });

    it('go no later for a second shake', () => {
        recalled();
        birds.scare();
        pass(100);
        birds.scare();
        pass(30);
        expect(waiting()).toBe(0);
    });

    it('go back to the wire at once when someone comes near as they wait', () => {
        recalled();
        feared = ({ x }): boolean => x === 450;
        const [late] = birds.here.filter(({ trip }) => {
            const { from } = trip;
            return from.at === 'perch' && from.perch === 5;
        });
        expect(late?.trip.since).toBeGreaterThan(14_400);
        pass(400);
        expect(late?.trip.since).toBeLessThanOrEqual(14_400);
        expect(goals()).toEqual(Array(6).fill('wire'));
        // As long as one of them waits, then no more.
        const others = waiting();
        expect(others).toBeGreaterThan(0);
        expect(others).toBeLessThan(4);
        feared = (): boolean => true;
        pass(400);
        expect(waiting()).toBe(0);
        pass(3000);
        expect(clock.next()).toBeGreaterThan(clock.now() + 400);
    });

    it('leave alone those who go for good as the picture shakes', () => {
        gather(3);
        storm();
        pass(3000);
        gather(0);
        birds.scare();
        const goes = birds.at().length;
        expect(goes).toBeGreaterThan(0);
        expect(birds.here).toEqual([]);
        pass(2500);
        expect(at(clock.now())).toEqual([]);
    });

    it('find another perch even when six are taken', () => {
        const row = Array.from({ length: 7 }, (_, i) => i);
        birds = birdsOn(row, () => 0.5);
        const spots = row.map((x) => ({ x: x * 90, y: 500, metre: 80 }));
        birds.place({ ...places, seats: spots, perches: spots });
        gather(6);
        storm();
        const taken = birds.here.map(({ trip: { to } }) =>
            to.at === 'perch' ? to.perch : -1,
        );
        const [free] = row.filter((perch) => !taken.includes(perch));
        const [first = 0] = taken;
        pass(3000);
        feared = ({ x }): boolean => x === first * 90;
        pass(400);
        expect(goals()).toEqual(Array(6).fill('perch'));
        expect(birds.here[0]?.trip.to).toEqual({ at: 'perch', perch: free });
    });

    it('have forgotten what they felt once they sit elsewhere', () => {
        gather(1);
        pass(5000);
        // It hangs under the wire for 2.3 s.
        rolls = [0.857, 0, 1];
        for (let i = 0; i < 3; i += 1) {
            birds.jolt(() => 0);
        }
        const [bird] = birds.here;
        const rest = bird?.temper.look.pose;
        expect(bird?.temper.reacted).toBe('swing');
        pass(500);
        // It leaves 180 ms later, for 1200 ms.
        rolls = [0.5, 0.5, 0, 0.2, 0];
        birds.jolt(() => 0);
        expect(at(5670)[0]?.pose).not.toEqual(rest);
        expect(at(6870)[0]?.pose.wings).toBeDefined();
        expect(at(6880)[0]).toMatchObject({ ...near, flies: false });
        expect(at(6880)[0]?.pose).toEqual(rest);
        expect(birds.isMoving).toBe(false);
    });

    it('look out every 400 ms, as long as one is on a perch', () => {
        gather(1);
        pass(5000);
        storm();
        const dues = new Set<number | undefined>();
        for (let time = 0; time < 1200; time += 100) {
            dues.add(clock.next());
            pass(100);
        }
        expect([...dues]).toEqual([5400, 5800, 6200]);
        birds.scare();
        pass(400);
        // Nothing until the wire has been quiet.
        expect(clock.next()).toBe(11_000);
    });

    it('go to no perch that is feared', () => {
        gather(1);
        feared = ({ x }): boolean => x === 900;
        storm();
        expect(birds.here[0]?.trip.to).toEqual({ at: 'perch', perch: 2 });
    });

    it('do nothing by themselves on their way', () => {
        gather(1);
        gather(2, 13_000);
        until(13_990);
        rolls = [0.9];
        until(14_000);
        const busy = birds.here.map(({ temper }) => temper.isBusy(14_000));
        expect(busy).toEqual([true, false]);
    });

    it('do nothing by themselves where nobody sees them', () => {
        birds.place({ ...places, perches: [] });
        gather(1);
        // At 14 s, then every 14 s.
        for (let time = 5000; time < 40_000; time += 5000) {
            storm(time);
        }
        expect(birds.isMoving).toBe(false);
        expect(birds.here[0]?.temper.isBusy(28_100)).toBe(false);
    });

    it('are forgotten with the picture', () => {
        gather(2);
        storm();
        pass(3000);
        birds.clear();
        expect(clock.next()).toBeUndefined();
        gather(2, 9000);
        expect(goals()).toEqual(['wire', 'wire']);
        storm(14_000);
        expect(goals()).toEqual(['perch', 'perch']);
    });

    it('have nobody to send when all have left meanwhile', () => {
        gather(1);
        storm();
        gather(0, 6000);
        pass(20_000);
        pass(20_000);
        gather(1, 50_000);
        expect(goals()).toEqual(['wire']);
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
