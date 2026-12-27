import { expect, it } from 'vitest';
import { Deliveries } from '../../../../assets/game/physics/deliveries';
import {
    deliveredAt,
    type Delivery,
    type Spot,
} from '../../../../assets/game/physics/delivery';

// Pushed 300 px straight, which takes 500 ms.
const push = (y: number): Delivery => ({
    from: { x: 0, y, angle: 1 },
    home: { x: 300, y },
    path: 'straight',
    radius: 20,
});

const step = (
    deliveries: Deliveries,
    ms: number,
): { home: number[]; moved: [number, Spot][] } => {
    const moved: [number, Spot][] = [];
    const home = deliveries.step(ms, (id, at) => {
        moved.push([id, at]);
    });
    return { home, moved };
};

it('moves each piece along its own flight, from when it started', () => {
    const deliveries = new Deliveries();
    deliveries.start(4, push(10));
    step(deliveries, 100);
    deliveries.start(7, push(20));

    expect(step(deliveries, 150)).toEqual({
        home: [],
        moved: [
            [4, deliveredAt(push(10), 250)],
            [7, deliveredAt(push(20), 150)],
        ],
    });
    expect(deliveries.running).toEqual([4, 7]);
});

it('says which are home, there exactly, on the step they arrive and until they are stopped', () => {
    const deliveries = new Deliveries();
    deliveries.start(4, push(10));
    step(deliveries, 250);
    deliveries.start(7, push(20));

    const arrival = step(deliveries, 250);

    expect(arrival.home).toEqual([4]);
    expect(arrival.moved[0]).toEqual([4, { x: 300, y: 10, angle: 0 }]);
    expect(deliveries.has(4)).toBe(true);
    deliveries.stop(4);
    expect(deliveries.has(4)).toBe(false);
    expect(step(deliveries, 100).moved).toHaveLength(1);
});

it('has nothing to do when no piece flies', () => {
    const deliveries = new Deliveries();

    expect(deliveries.running).toEqual([]);
    expect(deliveries.has(4)).toBe(false);
    expect(step(deliveries, 100)).toEqual({ home: [], moved: [] });
});
