import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { MONKEY, STEP } from '../../../../assets/game/physics/world';
import {
    BESIDE,
    carrying,
    expectOverhead,
    pieces,
    setup,
    spec,
} from './motor_fixture';

describe('what he holds', () => {
    it('goes with him, wherever he walks', () => {
        const harness = carrying();

        harness.carryOut({ type: 'walk', x: 100 });

        expectOverhead(harness);
    });

    it('is not his any more once the page is measured again: the pose and the request end', () => {
        const harness = carrying();
        expect(harness.last().pose).toBe('carry');

        harness.rebuild();
        harness.frame(2);

        expect(harness.last().pose).toBe('stand');
        const place = harness.ask({ type: 'place', piece: 1 });
        harness.frame();
        expect(place.outcomes).toEqual(['failed']);
    });

    it('is done at once for the piece he already holds, and fails for another: his hands are full', () => {
        const harness = carrying({
            specs: [...pieces, spec(3, 800, 680)],
            loose: [1, 3],
        });

        const same = harness.ask({ type: 'carry', piece: 1 });
        const other = harness.ask({ type: 'carry', piece: 3 });
        harness.frame();

        expect(same.outcomes).toEqual(['done']);
        expect(other.outcomes).toEqual(['failed']);
        expect(harness.world.piece(3)?.taken).toBe(false);
    });
});

it('keeps what he holds overhead when the visitor picks him up', () => {
    const harness = carrying();

    harness.world.grab(MONKEY, harness.monkey.position);
    harness.frame(3);

    expect(harness.motor.carrying).toBe(1);
    expectOverhead(harness);
});

describe('stopping while carrying', () => {
    it('keeps the piece in his hands', () => {
        const harness = carrying();

        const stop = harness.ask({ type: 'stop' });
        harness.frame();

        expect(stop.outcomes).toEqual(['done']);
        expect(harness.world.piece(1)?.taken).toBe(true);
        expect(harness.last().pose).toBe('carry');
    });
});

describe('dropping a piece', () => {
    it('lets the piece he holds fall, and ends at once', () => {
        const harness = carrying();

        const drop = harness.ask({ type: 'drop' });
        expect(drop.outcomes).toEqual(['done']);
        expect(harness.motor.carrying).toBeUndefined();
        harness.frame();
        expect(harness.last().pose).toBe('stand');
        expect(harness.world.piece(1)?.taken).toBe(false);
        // Out from under it, so that it falls to the floor.
        Body.setPosition(harness.monkey.body, { x: 100, y: 665 });
        harness.frame(120);

        expect(harness.at(1).y).toBeGreaterThan(640);
        expect(harness.world.piece(1)?.pinned).toBe(false);
    });

    it('falls past him without a blow, however large it is', () => {
        const board = spec(1, 600, 600, { width: 360, height: 180 });
        const harness = setup({ specs: [board], loose: [1] });
        const carry = harness.carryOut({ type: 'carry', piece: 1 });
        harness.frame(30);
        const { y } = harness.monkey.position;

        harness.ask({ type: 'drop' });
        let moved = 0;
        for (let i = 0; i < 95; i++) {
            harness.frame();
            moved = Math.max(moved, Math.abs(harness.monkey.position.y - y));
        }

        expect(carry).toEqual(['done']);
        expect(moved).toBeLessThan(2);
        expect(harness.heard('monkey.hit')).toEqual([]);
        expect(harness.at(1).y).toBeGreaterThan(600);
    });

    it('is nothing when he holds nothing', () => {
        const { ask, frame, last } = setup({ specs: pieces });

        const drop = ask({ type: 'drop' });
        frame();

        expect(drop.outcomes).toEqual(['done']);
        expect(last().pose).toBe('stand');
    });
});

describe('the page measured again while he carries', () => {
    it('does not make a carry of a piece he no longer holds', () => {
        const harness = setup({ specs: pieces, monkeyAt: BESIDE, loose: [1] });
        const carry = harness.ask({ type: 'carry', piece: 1 });
        harness.arrive();
        harness.motor.step(100);

        harness.rebuild();
        harness.frame(40);

        expect(carry.outcomes).toEqual(['failed']);
        expect(harness.last().pose).toBe('stand');
    });

    it('does not put back a piece the visitor freed since, nor say it was restored', () => {
        const harness = carrying();
        Body.setPosition(harness.monkey.body, { x: 595, y: 665 });
        const place = harness.ask({ type: 'place', piece: 1 });
        harness.arrive();
        harness.motor.step(100);
        const restored = (): number => harness.heard('item.restored').length;
        const before = restored();

        harness.rebuild();
        harness.world.grab(1, { x: 600, y: 680 });
        harness.world.release({ x: 0, y: 0 });
        harness.frame(40);

        expect(place.outcomes).toEqual(['failed']);
        expect(restored()).toBe(before);
        expect(harness.world.piece(1)?.pinned).toBe(false);
    });
});

describe('the page measured again on the frame a tween ends', () => {
    it('does not put back a piece the visitor freed since', () => {
        const harness = carrying();
        Body.setPosition(harness.monkey.body, { x: 595, y: 665 });
        const place = harness.ask({ type: 'place', piece: 1 });
        harness.arrive();
        harness.motor.step(100);
        harness.rebuild();
        harness.world.grab(1, { x: 600, y: 680 });
        harness.world.release({ x: 0, y: 0 });

        harness.world.step(STEP);
        harness.motor.step(400);
        harness.frame(40);

        expect(place.outcomes).toEqual(['failed']);
        expect(harness.world.piece(1)?.pinned).toBe(false);
    });

    it('does not answer done for a piece he no longer holds', () => {
        const harness = setup({ specs: pieces, monkeyAt: BESIDE, loose: [1] });
        const carry = harness.ask({ type: 'carry', piece: 1 });
        harness.arrive();
        harness.motor.step(100);
        harness.rebuild();

        harness.world.step(STEP);
        harness.motor.step(400);
        harness.frame(40);

        expect(carry.outcomes).toEqual(['failed']);
    });
});
