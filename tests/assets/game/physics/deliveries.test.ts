import { describe, expect, it } from 'vitest';
import {
    ASTRAY_FOR,
    Deliveries,
} from '../../../../assets/game/physics/deliveries';
import {
    deliveredAt,
    deliveryTime,
    type Delivery,
    type Spot,
} from '../../../../assets/game/physics/delivery';

// Pushed 300 px straight, which takes 500 ms.
const push = (y: number): Delivery => ({
    from: { x: 0, y, angle: 1 },
    home: { x: 300, y },
    path: 'straight',
    radius: 20,
    foot: 620,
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

describe('a piece that stops on its way', () => {
    // It stops at (300, 90) after 500 ms, tilted, then goes home in an arc.
    const stop: Spot = { x: 300, y: 90, angle: 0.4 };
    const sent: Delivery = {
        from: { x: 0, y: 90, angle: 0 },
        home: { x: 700, y: 50 },
        path: 'straight',
        radius: 20,
        foot: 620,
    };
    const onward: Delivery = { ...sent, from: stop, path: 'arc' };
    const stopping = (): Deliveries => {
        const deliveries = new Deliveries();
        deliveries.start(4, sent, stop);
        return deliveries;
    };

    it('is on its way there first, then astray for a while, and is not home', () => {
        const deliveries = stopping();

        expect(step(deliveries, 499).home).toEqual([]);
        expect(deliveries.astray(4)).toBe(false);
        expect(step(deliveries, 1)).toEqual({ home: [], moved: [[4, stop]] });
        expect(deliveries.astray(4)).toBe(true);
        expect(step(deliveries, ASTRAY_FOR - 1)).toEqual({
            home: [],
            moved: [[4, stop]],
        });
        expect(deliveries.astray(4)).toBe(true);
        expect(deliveries.running).toEqual([4]);
    });

    it('goes on home by itself when nobody sends it', () => {
        const deliveries = stopping();
        step(deliveries, 500 + ASTRAY_FOR);

        expect(deliveries.astray(4)).toBe(false);
        expect(step(deliveries, 100).moved).toEqual([
            [4, deliveredAt(onward, 100)],
        ]);
        const { home, moved } = step(deliveries, deliveryTime(onward));
        expect(home).toEqual([4]);
        expect(moved).toEqual([[4, { x: 700, y: 50, angle: 0 }]]);
    });

    it('goes home the way it is sent meanwhile', () => {
        const deliveries = stopping();
        step(deliveries, 600);
        deliveries.start(4, push(10));

        expect(deliveries.astray(4)).toBe(false);
        expect(step(deliveries, 500).home).toEqual([4]);
    });

    it('is the only one that is astray', () => {
        const deliveries = stopping();
        deliveries.start(7, push(20));
        step(deliveries, 500);

        expect(deliveries.astray(7)).toBe(false);
        expect(deliveries.astray(9)).toBe(false);
    });
});

it('has nothing to do when no piece flies', () => {
    const deliveries = new Deliveries();

    expect(deliveries.running).toEqual([]);
    expect(deliveries.has(4)).toBe(false);
    expect(step(deliveries, 100)).toEqual({ home: [], moved: [] });
});
