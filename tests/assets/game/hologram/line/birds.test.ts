import { beforeEach, describe, expect, it } from 'vitest';
import {
    Birds,
    wingsAt,
    type Swallow,
} from '../../../../../assets/game/hologram/line/birds';

const seats = [800, 700, 600].map((x) => ({ x, y: 300, metre: 100 }));
let birds: Birds;
let rolls: number[];
beforeEach(() => {
    rolls = [];
    birds = new Birds(3, () => rolls.shift() ?? 0);
});
const at = (now: number): Swallow[] => birds.at(now, seats, 1000);
const gather = (count: number, now = 0, calm = false): void => {
    birds.gather(count, now, calm);
};
const taken = (): number[] => birds.here.map(({ seat }) => seat);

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
        expect(birds.isMoving(0)).toBe(true);
        expect(at(1899)[0]?.wings).toBeDefined();
        expect(at(1900)[0]).toEqual({ ...seats[0], facing: -1 });
        expect(at(1900)[1]?.wings).toBeDefined();
        expect(birds.isMoving(2159)).toBe(true);
        expect(at(2160)[1]).toEqual({ ...seats[1], facing: 1 });
        expect(birds.isMoving(2160)).toBe(false);
    });

    it('come from out of the page, by the side and from as high as the dice say', () => {
        rolls = [0.49, 0, 0.5, 1];
        gather(2);
        expect(at(0)).toMatchObject([
            { x: -40, y: 240, metre: 100, facing: 1 },
            { x: 1040, y: 150, metre: 100, facing: -1 },
        ]);
        // The second has not left yet.
        expect(at(260)[1]?.x).toBe(1040);
        expect(at(261)[1]?.x).toBeLessThan(1040);
    });

    it('slow down as they come near, in bounds', () => {
        gather(1);
        const [half] = at(950);
        // Three quarters of the way are behind it.
        expect(half?.x).toBeCloseTo(800 - 840 / 4);
        // At the bottom of its second bound.
        expect(half?.y).toBeCloseTo(300 - 60 / 4 + 14 / 4);
        const [sixth] = at(1900 / 6);
        expect(sixth?.y).toBeCloseTo(300 - 74 * (5 / 6) ** 2);
        expect(half?.wings).toBe(wingsAt(950, 0));
    });

    it('leave the last first, the way they came', () => {
        rolls = [0, 0, 0, 0, 1, 0];
        gather(3);
        gather(1, 5000);
        expect(taken()).toEqual([0]);
        expect(at(5000)).toHaveLength(3);
        expect(at(5000)[2]).toEqual({ ...seats[2], facing: 1 });
        expect(at(5950)[2]).toMatchObject({ x: 600 + 440 / 4, facing: 1 });
        // It comes over the wire as it bounds away, too.
        expect(at(5950)[2]?.y).toBeCloseTo(300 - 60 / 4 + 14 / 4);
        // The second waits a little before it follows.
        expect(at(5260)[1]?.wings).toBeUndefined();
        expect(at(5261)[1]).toMatchObject({ facing: -1 });
        expect(at(6899)).toHaveLength(3);
        expect(at(6900)).toHaveLength(2);
        expect(birds.isMoving(7159)).toBe(true);
        expect(at(7160)).toEqual([{ ...seats[0], facing: -1 }]);
        expect(birds.isMoving(7160)).toBe(false);
    });

    it('turn back from where they are when they are no longer wanted', () => {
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
        gather(3, 5000);
        expect(at(5000)[2]?.x).toBe(-40);
        expect(at(5001)[2]?.x).toBeGreaterThan(-40);
    });

    it('look to one side or the other', () => {
        birds = new Birds(4, () => 0);
        gather(4, 0, true);
        const four = [...seats, { x: 500, y: 300, metre: 100 }];
        expect(birds.at(0, four, 1000).map(({ facing }) => facing)).toEqual([
            -1, 1, 1, -1,
        ]);
    });

    it('take the seats that others leave', () => {
        gather(2);
        gather(1, 5000);
        gather(2, 5100);
        expect(taken()).toEqual([0, 1]);
        expect(at(5100)).toHaveLength(3);
        gather(2, 9000);
        expect(at(9000)).toHaveLength(2);
    });

    it('are there and gone at once under reduced motion', () => {
        gather(2, 100, true);
        expect(at(100)).toEqual([
            { ...seats[0], facing: -1 },
            { ...seats[1], facing: 1 },
        ]);
        expect(birds.isMoving(100)).toBe(false);
        gather(1, 200, true);
        expect(at(200)).toHaveLength(1);
    });

    it('go with the picture, and none sits where there is no seat', () => {
        gather(3);
        expect(birds.at(5000, seats.slice(0, 1), 1000)).toHaveLength(1);
        birds.clear();
        expect(at(5000)).toEqual([]);
        expect(taken()).toEqual([]);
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
