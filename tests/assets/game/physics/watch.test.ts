import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { CIGARETTE, MONKEY, STEP } from '../../../../assets/game/physics/world';
import {
    cigaretteAt,
    setup,
    withCigarette,
    withMonkey,
    type MonkeyHarness,
} from './world_fixture';

// Out of the page by the top or a side, he is said to have left once he has been out for 1.5 s of
// game time and the visitor does not hold him.
describe('the monkey leaving the page', () => {
    // High enough that he is still falling back after the 1.5 s wait.
    const above = { x: 400, y: -5000 };
    const placeAt = (
        harness: MonkeyHarness,
        at: { x: number; y: number },
    ): void => {
        Body.setPosition(harness.monkey.body, at);
        Body.setVelocity(harness.monkey.body, { x: 0, y: 0 });
    };

    it('says so once he has been out for 1.5 s, by the top', () => {
        const harness = withMonkey();
        placeAt(harness, above);

        harness.advance(85);
        expect(harness.events('monkey.left')).toEqual([]);

        harness.advance(10);
        expect(harness.events('monkey.left')).toEqual([{ side: 'top' }]);
    });

    it('says the side he went by, on the floor that goes on beyond the page or past its end', () => {
        const left = withMonkey();
        placeAt(left, { x: -100, y: 665 });
        left.advance(100);
        expect(left.events('monkey.left')).toEqual([{ side: 'left' }]);

        const right = withMonkey();
        placeAt(right, { x: 1100, y: 665 });
        right.advance(100);
        expect(right.events('monkey.left')).toEqual([{ side: 'right' }]);

        const beyond = withMonkey();
        placeAt(beyond, { x: 1500, y: 2000 });
        beyond.advance(100);
        expect(beyond.events('monkey.left')).toEqual([{ side: 'right' }]);
    });

    it('says it again every 1.5 s while he is still out, as who heard it may have been busy', () => {
        const harness = withMonkey();
        placeAt(harness, above);

        harness.advance(200);

        expect(harness.events('monkey.left')).toHaveLength(2);
    });

    it('says nothing once he is back inside, and starts again for the next exit', () => {
        const harness = withMonkey();
        placeAt(harness, above);
        harness.advance(100);
        expect(harness.events('monkey.left')).toHaveLength(1);

        placeAt(harness, { x: 300, y: 665 });
        harness.advance(150);
        expect(harness.events('monkey.left')).toHaveLength(1);

        placeAt(harness, above);
        harness.advance(100);
        expect(harness.events('monkey.left')).toHaveLength(2);
    });

    it('does not count him out while any of him is inside, set down on the edge', () => {
        const harness = withMonkey();
        placeAt(harness, { x: -19, y: 665 });

        harness.advance(200);

        expect(harness.events('monkey.left')).toEqual([]);
    });

    it('says nothing when he is back inside before the wait is over, and counts again from the next exit', () => {
        const harness = withMonkey();
        placeAt(harness, above);
        harness.advance(60);
        placeAt(harness, { x: 300, y: 665 });
        harness.advance(100);
        expect(harness.events('monkey.left')).toEqual([]);

        placeAt(harness, above);
        harness.advance(60);
        expect(harness.events('monkey.left')).toEqual([]);
        harness.advance(40);
        expect(harness.events('monkey.left')).toHaveLength(1);
    });

    it('counts the 1.5 s from the latest exit, not from one he came back from', () => {
        const harness = withMonkey();
        placeAt(harness, above);
        harness.advance(60);
        placeAt(harness, { x: 300, y: 665 });
        harness.advance(5);

        placeAt(harness, above);
        harness.advance(50);

        expect(harness.events('monkey.left')).toEqual([]);
        harness.advance(45);
        expect(harness.events('monkey.left')).toHaveLength(1);
    });

    it('says nothing while the visitor holds him, and waits again from the moment he lets go', () => {
        const harness = withMonkey();
        placeAt(harness, above);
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
        const back = withMonkey();
        placeAt(back, above);
        back.advance(1);
        placeAt(back, { x: 300, y: 300 });
        back.tickClock(1750);
        expect(back.events('monkey.left')).toEqual([]);

        const held = withMonkey();
        placeAt(held, above);
        held.advance(1);
        held.world.grab(MONKEY, above);
        held.tickClock(1750);
        expect(held.events('monkey.left')).toEqual([]);
    });

    it('puts a wait on the game clock, which the sleeping loop wakes for', () => {
        const harness = withMonkey();
        expect(harness.clock.next()).toBeUndefined();

        placeAt(harness, above);
        harness.advance(1);

        expect(harness.clock.next()).toBeDefined();
    });

    it('drops the wait when the page is measured again', () => {
        const harness = withMonkey();
        placeAt(harness, above);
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
    const inHand = (): MonkeyHarness => {
        const h = withCigarette();
        h.world.grab(CIGARETTE, cigaretteAt(h.world));
        return h;
    };
    // The hand's spring takes a moment to bring it there.
    const at = (h: MonkeyHarness, point: { x: number; y: number }): void => {
        h.world.drag(point);
        h.advance(60);
    };

    it('is out of his reach only in the hand and up there', () => {
        expect(withMonkey().world.cigaretteOutOfReach).toBe(false);
        const h = inHand();
        expect(h.world.cigaretteOutOfReach).toBe(false);
        at(h, high);
        expect(h.world.cigaretteOutOfReach).toBe(true);

        h.world.release({ x: 0, y: 0 });

        expect(h.world.cigarette()?.y).toBeLessThan(345);
        expect(h.world.cigaretteOutOfReach).toBe(false);
    });

    it('is said after 8 s of it, and every 8 s while it lasts', () => {
        const h = inHand();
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
        const h = inHand();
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
        const free = inHand();
        at(free, high);
        free.world.release({ x: 0, y: 0 });
        free.tickClock(10_000 + STEP);
        expect(free.events('cig.withheld')).toEqual([]);

        const gone = inHand();
        at(gone, high);
        gone.world.pickUpCigarette(false);
        gone.advance(1);
        expect(gone.clock.next()).toBeUndefined();
    });

    it('drops the wait when the page is measured again', () => {
        const h = inHand();
        at(h, high);
        expect(h.clock.next()).toBeDefined();

        h.world.dispose();

        expect(h.clock.next()).toBeUndefined();
    });
});
