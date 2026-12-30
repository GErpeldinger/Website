import { describe, expect, it } from 'vitest';
import { Airtime } from '../../../../assets/game/physics/airtime';

const fly = (air: Airtime, steps: number, y = 3, x = 0, spring = 1): void => {
    for (let i = 0; i < steps; i++) {
        air.fly({ speed: Math.hypot(x, y), velocity: { x, y } }, spring);
    }
};

describe('his time in the air', () => {
    it('ends with a fall once it was long, at the most he came down at', () => {
        const air = new Airtime();
        expect(air.began).toBe(false);

        fly(air, 5);
        expect([air.began, air.isLong]).toEqual([true, false]);
        expect(air.land(false)).toBeUndefined();
        expect(air.began).toBe(false);

        fly(air, 5, 7);
        fly(air, 1, 4);
        expect(air.isLong).toBe(true);
        expect(air.land(false)).toEqual({ speed: 7 });
        // Each fall counts from its own start.
        fly(air, 6, 2);
        expect(air.land(false)).toEqual({ speed: 2 });
    });

    it('is no fall when a hand or an edge ends it', () => {
        const air = new Airtime();
        fly(air, 20);

        expect(air.land(true)).toBeUndefined();
        expect(air.land(false)).toBeUndefined();
    });

    it('is a tumble from a speed that goes with his size, until he has stood', () => {
        const air = new Airtime();
        fly(air, 1, 0, 9.9);
        expect(air.tumbling).toBe(false);
        fly(air, 1, 0, 10, 1.2);
        expect(air.tumbling).toBe(false);
        fly(air, 1, 0, 10);
        expect(air.tumbling).toBe(true);
        // Slower since, he tumbles still.
        fly(air, 1);
        expect(air.tumbling).toBe(true);

        for (let i = 0; i < 9; i++) {
            air.land(false);
        }
        expect(air.tumbling).toBe(true);
        // Off his feet again: he has to stand anew.
        fly(air, 1);
        for (let i = 0; i < 9; i++) {
            air.land(false);
        }
        expect(air.tumbling).toBe(true);
        air.land(false);
        expect(air.tumbling).toBe(false);
    });

    it('is a tumble no more once he is held, or put right', () => {
        const air = new Airtime();
        fly(air, 1, 20);
        air.land(true);
        expect(air.tumbling).toBe(false);

        fly(air, 1, 20);
        air.right();
        expect(air.tumbling).toBe(false);
    });

    it('is no tumble by his own jump, until he lands or is thrown', () => {
        const air = new Airtime();
        air.leap();
        fly(air, 1, 20);
        expect([air.leaping, air.tumbling]).toEqual([true, false]);

        air.thrown();
        fly(air, 1, 20);
        expect([air.leaping, air.tumbling]).toEqual([false, true]);

        air.leap();
        air.land(false);
        expect(air.leaping).toBe(false);
    });

    it('is a throw from a blast or the hand until he lands, not from an edge', () => {
        const air = new Airtime();
        expect(air.isThrown).toBe(false);
        air.thrown();
        fly(air, 9);
        expect(air.isThrown).toBe(true);
        air.land(false);
        expect(air.isThrown).toBe(false);

        air.land(true, true);
        fly(air, 9);
        expect(air.isThrown).toBe(true);

        air.land(true);
        expect(air.isThrown).toBe(false);
    });
});
