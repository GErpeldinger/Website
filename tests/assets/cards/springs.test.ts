import { describe, expect, it } from 'vitest';
import type { Edges } from '../../../assets/cards/edges';
import { Springs } from '../../../assets/cards/springs';

const all = (edge: number): Edges => [edge, edge, edge, edge];
// Far enough in time for any of them to be at its end.
const run = (springs: Springs, to: Edges, frames = 200): void => {
    for (let frame = 0; frame < frames; frame++) {
        springs.move(to, all(20), 16);
    }
};

describe('the springs of the edges', () => {
    it('gather speed by small steps, each at its own pace', () => {
        const springs = new Springs(all(0));

        springs.move(all(100), [10, 20, 0, 10], 4);
        expect(springs.at).toEqual([
            expect.closeTo(0.16, 6),
            expect.closeTo(0.64, 6),
            0,
            expect.closeTo(0.16, 6),
        ]);

        // The same in one frame of two steps, the damping included.
        const other = new Springs(all(0));
        other.move(all(100), all(10), 8);
        expect(other.at[0]).toBeCloseTo(0.469504, 6);
        springs.move(all(100), all(10), 4);
        expect(springs.at[0]).toBeCloseTo(0.469504, 6);
    });

    it('take a shorter step to end a frame', () => {
        const springs = new Springs(all(0));

        springs.move(all(100), all(10), 2);

        expect(springs.at[0]).toBeCloseTo(0.04, 6);
    });

    it('don’t catch up a late frame', () => {
        const late = new Springs(all(0));
        const long = new Springs(all(0));

        late.move(all(100), all(10), 5000);
        long.move(all(100), all(10), 60);

        expect(late.at).toEqual(long.at);
    });

    it('go a little past their end, then stop there', () => {
        const springs = new Springs(all(0));
        let most = 0;
        for (let frame = 0; frame < 200; frame++) {
            springs.move(all(100), all(20), 16);
            most = Math.max(most, springs.at[0]);
        }

        expect(most).toBeGreaterThan(100.5);
        expect(most).toBeLessThan(102);
        expect(springs.isAt(all(100))).toBe(true);
    });

    it('keep their speed when they are told to go back', () => {
        const springs = new Springs(all(0));
        run(springs, all(100), 5);
        const [before] = springs.at;

        springs.move(all(0), all(20), 16);

        expect(springs.at[0]).toBeGreaterThan(before);
    });

    it('jump there without any speed left', () => {
        const springs = new Springs(all(0));
        run(springs, all(100), 5);

        springs.jump(all(-3));

        expect(springs.at).toEqual(all(-3));
        expect(springs.isAt(all(-3))).toBe(true);
        springs.move(all(-3), all(20), 16);
        expect(springs.at).toEqual(all(-3));
    });

    it('are at their end when they are all near it, and slow', () => {
        const springs = new Springs(all(0));

        expect(springs.isAt([0, 0, 0, 0.05])).toBe(false);
        expect(springs.isAt([0, -0.05, 0, 0])).toBe(false);
        expect(springs.isAt(all(0.04))).toBe(true);
        // 1 px per second, though still near.
        springs.move(all(1), [0, 0, Math.sqrt(250), 0], 4);
        expect(springs.isAt(all(0))).toBe(false);
        springs.jump(all(0));
        springs.move(all(-1), [0, 0, Math.sqrt(250), 0], 4);
        expect(springs.isAt(all(0))).toBe(false);
    });
});

describe('a card kept under the pointer', () => {
    it('has its edges a pixel past it', () => {
        const springs = new Springs([-66, -22, 22, 66]);

        const open: Edges = [-99, -55, 55, 99];
        springs.keep(1, 40, open);
        expect(springs.at).toEqual([-66, -22, 41, 66]);
        springs.keep(1, -40, open);
        expect(springs.at).toEqual([-66, -41, 41, 66]);
        springs.keep(1, 0, open);
        expect(springs.at).toEqual([-66, -41, 41, 66]);
    });

    it('is not held past where its edges go', () => {
        const springs = new Springs([-66, -22, 22, 66]);

        springs.keep(1, 54.5, [-99, -55, 55, 99]);
        expect(springs.at).toEqual([-66, -22, 55, 66]);
        springs.keep(1, -54.5, [-99, -55, 55, 99]);
        expect(springs.at).toEqual([-66, -55, 55, 66]);
    });

    it('is not held by a pointer that is out of where it goes', () => {
        const springs = new Springs([-66, -22, 22, 66]);

        springs.keep(1, -55.1, [-99, -55, 55, 99]);
        springs.keep(1, 55.1, [-99, -55, 55, 99]);
        expect(springs.at).toEqual([-66, -22, 22, 66]);
        springs.keep(1, -55, [-99, -55, 55, 99]);
        springs.keep(1, 55, [-99, -55, 55, 99]);
        expect(springs.at).toEqual([-66, -55, 55, 66]);
    });

    it('turns round at once, without the speed it closed with', () => {
        const closing = (): Springs => {
            const springs = new Springs([-100, -50, 50, 100]);
            run(springs, [-100, 0, 0, 100], 3);
            return springs;
        };
        const kept = closing();
        kept.keep(1, 49, [-100, -50, 50, 100]);
        kept.keep(1, -49, [-100, -50, 50, 100]);
        const free = closing();

        kept.move([-100, -50, 50, 100], all(0), 4);
        free.move([-100, -50, 50, 100], all(0), 4);

        expect(kept.at.slice(1, 3)).toEqual([-50, 50]);
        expect(free.at[1]).toBeGreaterThan(-49);
    });

    it('goes on closing until it comes to the pointer', () => {
        const springs = new Springs([-100, -50, 50, 100]);
        run(springs, [-100, 0, 0, 100], 2);
        const [, before] = springs.at;
        springs.keep(1, 0, [-100, -50, 50, 100]);

        springs.move([-100, 0, 0, 100], all(0), 4);

        expect(springs.at[1]).toBeGreaterThan(before);
    });

    it('keeps the speed it opens with', () => {
        const springs = new Springs([-100, 0, 0, 100]);
        run(springs, [-100, -90, 90, 100], 2);
        springs.keep(1, 80, [-100, -90, 90, 100]);
        springs.keep(1, -80, [-100, -90, 90, 100]);

        springs.move([-100, -90, 90, 100], all(0), 4);

        expect(springs.at[1]).toBeLessThan(-81);
        expect(springs.at[2]).toBeGreaterThan(81);
    });
});
