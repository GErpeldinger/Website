import { describe, expect, it } from 'vitest';
import { Flight, flightLean } from '../../../../assets/game/physics/flight';

// As low as his middle goes.
const FLOOR = 665;
const HERE = { x: 300, y: 400 };

describe('the way to a point', () => {
    it('is straight at it: 5 px, then 0.6 more at each step', () => {
        const flight = new Flight({ x: 600, y: 0 });
        expect(flight.next(HERE, FLOOR)).toEqual({ x: 3, y: -4 });
        expect(flight.next(HERE, FLOOR).x).toBeCloseTo(3.36);
        flight.to = { x: 0, y: 400 };
        expect(flight.next(HERE, FLOOR).x).toBeCloseTo(-6.2);
    });

    it('gains 0.04 a step from 22 on', () => {
        const flight = new Flight({ x: 9000, y: 400 });
        flight.slow(22 / 5);
        expect(flight.next(HERE, FLOOR).x).toBeCloseTo(22);
        expect(flight.next(HERE, FLOOR).x).toBeCloseTo(22.04);
        flight.slow(0.5);
        expect(flight.next(HERE, FLOOR).x).toBeCloseTo(11.04);
        expect(flight.next(HERE, FLOOR).x).toBeCloseTo(11.64);
    });

    it('ends on it, or with his soles on the floor', () => {
        expect(new Flight({ x: 302, y: 401 }).next(HERE, FLOOR)).toEqual({
            x: 2,
            y: 1,
        });
        expect(new Flight(HERE).next(HERE, FLOOR)).toEqual({ x: 0, y: 0 });
        const low = { x: 300, y: 663 };
        expect(new Flight({ x: 300, y: 900 }).next(low, FLOOR).y).toBeCloseTo(
            2,
        );
    });
});

describe('how he leans', () => {
    it('turns by a fifth of what is left to the way he goes, up or down', () => {
        const up = { x: 3, y: -3 };
        expect(flightLean(0, 1, up)).toBeCloseTo(-Math.PI / 20);
        expect(flightLean(0, -1, { x: -3, y: -3 })).toBeCloseTo(Math.PI / 20);
        expect(flightLean(1, 1, { x: 3, y: 0 })).toBeCloseTo(0.8);
    });
});
