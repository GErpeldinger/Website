import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { MONKEY } from '../../../../assets/game/physics/world';
import type { MonkeyRequest } from '../../../../assets/game/ports/monkey';
import {
    put,
    row,
    setup,
    solid,
    taken,
    type Harness,
    TWICE,
    twice,
} from './motor_fixture';

const scoop: MonkeyRequest = {
    type: 'scoop',
    pieces: [1, 2, 3],
    pace: 'run',
};
const scene = (): Harness => setup({ specs: row, loose: [1, 2, 3] });
// How high each piece is over his centre.
const heights = (harness: Harness): number[] =>
    [1, 2, 3].map((id) =>
        Math.round(harness.monkey.position.y - harness.at(id).y),
    );

describe('scooping pieces up', () => {
    it('stacks them over his head, the first at the bottom, and ends once all are up', () => {
        const harness = scene();

        expect(harness.carryOut(scoop)).toEqual(['done']);
        expect(harness.motor.carrying).toEqual([1, 2, 3]);
        expect(heights(harness)).toEqual([52, 76, 100]);
        expect(harness.last().pose).toBe('carry');
        expect(harness.monkey.destination).toBeUndefined();

        harness.carryOut({ type: 'go', to: { x: 100 } });
        expect(heights(harness)).toEqual([52, 76, 100]);
        expect(harness.at(1).x).toBeCloseTo(harness.monkey.position.x);
    });

    it('lifts one while he runs for the next', () => {
        const harness = scene();
        harness.ask(scoop);
        harness.until(() => harness.motor.carrying.length > 0);
        const { x } = harness.monkey.position;

        harness.frame(5);

        expect(harness.monkey.position.x - x).toBeGreaterThan(25);
        expect(heights(harness)[0]).toBeGreaterThan(0);
        expect(heights(harness)[0]).toBeLessThan(52);
    });

    it('holds out a hand to the next one as he comes near it', () => {
        const harness = scene();
        harness.ask(scoop);
        const ahead: number[] = [];
        harness.until(() => {
            if (harness.last().loads?.[0]?.how === 'takes') {
                ahead.push(harness.at(1).x - harness.monkey.position.x);
            }
            return harness.motor.carrying.length > 0;
        });

        // From 30 px, where he takes it, to 26 further.
        expect(ahead[0]).toBeLessThanOrEqual(56);
        expect(ahead[0]).toBeGreaterThan(46);
        expect(ahead.at(-1)).toBeLessThan(40);
    });

    it('holds it out from there to the pixel', () => {
        const from = (gap: number): string | undefined => {
            const harness = scene();
            const { y } = harness.monkey.position;
            put(harness.monkey, { x: harness.at(1).x - gap, y });
            harness.ask(scoop);
            harness.motor.step(0);
            return harness.last().loads?.[0]?.how;
        };

        expect(from(56)).toBe('takes');
        expect(from(56.1)).toBeUndefined();
    });

    it('runs through the loose pieces', () => {
        const harness = scene();
        harness.ask(scoop);
        harness.frame(2);

        expect(solid(harness.monkey)).toBe(false);
    });

    it('goes on from what he has when it is asked again', () => {
        const harness = scene();
        const first = harness.ask(scoop);
        harness.until(() => harness.motor.carrying.length === 2);
        first.task.cancel();
        // Cut short, what he has is overhead at once, and he stands.
        harness.frame();
        expect(heights(harness).slice(0, 2)).toEqual([52, 76]);
        expect(harness.monkey.destination).toBeUndefined();

        expect(harness.carryOut(scoop)).toEqual(['done']);
        expect(harness.motor.carrying).toEqual([1, 2, 3]);
        expect(harness.carryOut(scoop)).toEqual(['done']);
    });

    it('is content with those that are left, and fails with none', () => {
        const harness = scene();
        harness.world.restore(2);
        expect(harness.carryOut(scoop)).toEqual(['done']);
        expect(harness.motor.carrying).toEqual([1, 3]);

        expect(setup({ specs: row }).carryOut(scoop)).toEqual(['failed']);
    });

    it('ends with what he holds once nothing weighs, or fails with none', () => {
        const holding = scene();
        const { outcomes } = holding.ask(scoop);
        holding.until(() => holding.motor.carrying.length === 1);
        holding.world.setZeroGravity(true);
        holding.frame(30);
        expect(outcomes).toEqual(['done']);
        expect(holding.motor.carrying).toEqual([1]);

        const thrown = scene();
        const { outcomes: none } = thrown.ask(scoop);
        thrown.world.setZeroGravity(true);
        thrown.monkey.struck();
        Body.setVelocity(thrown.monkey.body, { x: 14, y: -4 });
        thrown.frame(3);
        expect(none).toEqual(['failed']);
    });

    it('fails as soon as they are spilled, and stops there', () => {
        const harness = scene();
        const { outcomes } = harness.ask(scoop);
        harness.until(() => harness.motor.carrying.length === 2);
        harness.world.grab(MONKEY, harness.monkey.position);
        expect(outcomes).toEqual([]);

        harness.frame();

        expect(outcomes).toEqual(['failed']);
        expect(taken(harness)).toEqual([false, false, false]);
        expect(harness.monkey.destination).toBeUndefined();
    });
});

it('is from twice as far when he is twice as big, up to over his head', () => {
    const harness = setup({
        specs: twice(row),
        bounds: TWICE,
        loose: [1, 2, 3],
    });
    const { ask, monkey, motor, until } = harness;
    const { outcomes } = ask({ ...scoop, pieces: [1] });
    const { x } = harness.at(1);
    until(() => motor.carrying.length > 0);
    expect(x - monkey.position.x).toBeLessThanOrEqual(60);
    expect(x - monkey.position.x).toBeGreaterThan(46);
    // He held out his hand 26 of his own px before that.
    const from = harness.shown.findIndex(({ loads }) => loads);
    expect(harness.shown[from]?.loads?.[0]?.x).toBeGreaterThan(50);
    until(() => outcomes.length > 0);
    expect(heights(harness)[0]).toBe(104);
});
