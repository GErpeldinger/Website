import { describe, expect, it } from 'vitest';
import type {
    ExitSide,
    Point,
} from '../../../../assets/game/events/game_events';
import { MONKEY, STEP } from '../../../../assets/game/physics/world';
import {
    put,
    setup,
    spec,
    withCigaretteInHand,
    withMonkey,
    type MonkeyHarness,
} from './world_fixture';

// Out of the page by the top or a side, he is said to have left once he has been out for 1.5 s of
// game time and the visitor does not hold him.
describe('the monkey leaving the page', () => {
    // High enough that he is still falling back after the 1.5 s wait.
    const above = { x: 400, y: -5000 };
    const gone = (at: Point = above): MonkeyHarness => {
        const harness = withMonkey();
        put(harness.monkey, at);
        return harness;
    };

    it('says so once he has been out for 1.5 s, by the top', () => {
        const harness = gone();

        harness.advance(85);
        expect(harness.events('monkey.left')).toEqual([]);

        harness.advance(10);
        expect(harness.events('monkey.left')).toEqual([{ side: 'top' }]);
    });

    it('says so of one left on a piece so high that his head is out of the page', () => {
        const left = (top: number): unknown[] => {
            const { monkey, advance, events } = withMonkey({
                specs: [spec(1, 500, top + 30, { height: 60 })],
            });
            put(monkey, { x: 500, y: top - 35 });
            advance(100);
            return events('monkey.left');
        };

        expect(left(25)).toEqual([{ side: 'top' }]);
        expect(left(45)).toEqual([]);
    });

    it.each<[string, ExitSide, Point]>([
        ['on the floor beyond the page', 'left', { x: -100, y: 665 }],
        ['on the floor beyond the page', 'right', { x: 1100, y: 665 }],
        ['past the end of that floor', 'right', { x: 1500, y: 2000 }],
    ])('says the side he went by, %s: %s', (_where, side, at) => {
        const { advance, events } = gone(at);

        advance(100);

        expect(events('monkey.left')).toEqual([{ side }]);
    });

    it('says it again every 1.5 s while he is still out, as who heard it may have been busy', () => {
        const harness = gone();

        harness.advance(200);

        expect(harness.events('monkey.left')).toHaveLength(2);
    });

    it('says nothing once he is back inside, and starts again for the next exit', () => {
        const harness = gone();
        harness.advance(100);
        expect(harness.events('monkey.left')).toHaveLength(1);

        put(harness.monkey, { x: 300, y: 665 });
        harness.advance(150);
        expect(harness.events('monkey.left')).toHaveLength(1);

        put(harness.monkey, above);
        harness.advance(100);
        expect(harness.events('monkey.left')).toHaveLength(2);
    });

    it('does not count him out while any of him is inside, set down on the edge', () => {
        const harness = gone({ x: -19, y: 665 });

        harness.advance(200);

        expect(harness.events('monkey.left')).toEqual([]);
    });

    it('says nothing when he is back inside before the wait is over, and counts again from the next exit', () => {
        const harness = gone();
        harness.advance(60);
        put(harness.monkey, { x: 300, y: 665 });
        harness.advance(100);
        expect(harness.events('monkey.left')).toEqual([]);

        put(harness.monkey, above);
        harness.advance(60);
        expect(harness.events('monkey.left')).toEqual([]);
        harness.advance(40);
        expect(harness.events('monkey.left')).toHaveLength(1);
    });

    it('counts the 1.5 s from the latest exit, not from one he came back from', () => {
        const harness = gone();
        harness.advance(60);
        put(harness.monkey, { x: 300, y: 665 });
        harness.advance(5);

        put(harness.monkey, above);
        harness.advance(50);

        expect(harness.events('monkey.left')).toEqual([]);
        harness.advance(45);
        expect(harness.events('monkey.left')).toHaveLength(1);
    });

    it('says nothing while the visitor holds him, and waits again from the moment he lets go', () => {
        const harness = gone();
        harness.advance(30);
        harness.world.grab(MONKEY, above);

        harness.advance(200);
        expect(harness.events('monkey.left')).toEqual([]);

        harness.world.release({ x: 0, y: 0 });
        harness.advance(80);
        expect(harness.events('monkey.left')).toEqual([]);
        harness.advance(20);
        expect(harness.events('monkey.left')).toHaveLength(1);
    });

    it('does not say it for a timer that fires when he is back inside or taken, before a step noticed', () => {
        const back = gone();
        back.advance(1);
        put(back.monkey, { x: 300, y: 300 });
        back.tickClock(1750);
        expect(back.events('monkey.left')).toEqual([]);

        const held = gone();
        held.advance(1);
        held.world.grab(MONKEY, above);
        held.tickClock(1750);
        expect(held.events('monkey.left')).toEqual([]);
    });

    it('puts a wait on the game clock, which the sleeping loop wakes for', () => {
        const harness = withMonkey();
        expect(harness.clock.next()).toBeUndefined();

        put(harness.monkey, above);
        harness.advance(1);

        expect(harness.clock.next()).toBeDefined();
    });

    it('drops the wait when the page is measured again', () => {
        const harness = gone();
        harness.advance(1);

        harness.world.dispose();

        expect(harness.clock.next()).toBeUndefined();
    });

    it('has no one to watch before he is added', () => {
        const { world, advance, events } = setup({ specs: [] });

        advance(100);

        expect(world.monkey).toBeUndefined();
        expect(events('monkey.left')).toEqual([]);
    });
});

// 480 steps are 8 s of game time. The page is 700 px high: over y = 345 no jump of his reaches.
describe('keeping the cigarette out of his reach', () => {
    const high = { x: 600, y: 60 };
    const low = { x: 600, y: 600 };
    // The hand's spring takes a moment to bring it there.
    const at = (h: MonkeyHarness, point: Point): void => {
        h.world.drag(point);
        h.advance(60);
    };

    it('is out of his reach only up there, and no longer once it falls', () => {
        expect(withMonkey().world.quarry.isOutOfReach).toBe(false);
        const h = withCigaretteInHand();
        expect(h.world.quarry.isOutOfReach).toBe(false);
        at(h, high);
        expect(h.world.quarry.isOutOfReach).toBe(true);

        h.world.release({ x: 0, y: 0 });

        expect(h.world.cigarette()?.y).toBeLessThan(345);
        expect(h.world.quarry.isOutOfReach).toBe(false);
    });

    it('is said after 8 s of it, and every 8 s while it lasts', () => {
        const h = withCigaretteInHand();
        at(h, high);

        h.advance(410);
        expect(h.events('cig.withheld')).toEqual([]);
        h.advance(70);
        expect(h.events('cig.withheld')).toEqual([undefined]);

        h.advance(410);
        expect(h.events('cig.withheld')).toHaveLength(1);
        h.advance(80);
        expect(h.events('cig.withheld')).toHaveLength(2);
    });

    it('counts from zero again once it was within his reach', () => {
        const h = withCigaretteInHand();
        at(h, high);
        h.advance(380);
        at(h, low);
        expect(h.clock.next()).toBeUndefined();
        at(h, high);

        h.advance(410);
        expect(h.events('cig.withheld')).toEqual([]);
        h.advance(70);
        expect(h.events('cig.withheld')).toHaveLength(1);
    });

    it('is not said once he let go or it is gone, even before a step noticed', () => {
        const free = withCigaretteInHand();
        at(free, high);
        free.world.release({ x: 0, y: 0 });
        free.tickClock(10_000 + STEP);
        expect(free.events('cig.withheld')).toEqual([]);

        const gone = withCigaretteInHand();
        at(gone, high);
        gone.world.pickUpCigarette(false);
        gone.advance(1);
        expect(gone.clock.next()).toBeUndefined();
    });

    it('drops the wait when the page is measured again', () => {
        const h = withCigaretteInHand();
        at(h, high);
        expect(h.clock.next()).toBeDefined();

        h.world.dispose();

        expect(h.clock.next()).toBeUndefined();
    });
});
