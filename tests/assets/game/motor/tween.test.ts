import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { lerp } from '../../../../assets/game/motor/monkey_motor';
import { STEP } from '../../../../assets/game/physics/world';
import {
    BESIDE,
    carrying,
    expectOverhead,
    pieces,
    setup,
} from './motor_fixture';

describe('lerp', () => {
    it('goes from the first number to the second as the progress goes from 0 to 1', () => {
        expect(lerp(10, 30, 0)).toBe(10);
        expect(lerp(10, 30, 1)).toBe(30);
        expect(lerp(10, 30, 0.25)).toBe(15);
        expect(lerp(-70, 0, 0.5)).toBe(-35);
        expect(lerp(30, 10, 0.5)).toBe(20);
    });
});

describe('a tween', () => {
    it('starts from the piece, whatever time the frame it starts in adds', () => {
        const harness = setup({ specs: pieces, monkeyAt: BESIDE, loose: [1] });
        const before = harness.at(1);
        harness.ask({ type: 'carry', piece: 1 });
        harness.world.step(STEP);

        harness.motor.step(200);

        expect(harness.at(1).x).toBeCloseTo(before.x, 0);
        expect(harness.at(1).y).toBeCloseTo(before.y, 0);
    });

    it('puts a piece cut short while it is thrown back overhead', () => {
        const harness = carrying();
        Body.setPosition(harness.monkey.body, { x: 595, y: 665 });
        const place = harness.ask({ type: 'place', piece: 1 });
        harness.world.step(STEP);
        harness.motor.step(0);
        harness.motor.step(150);

        place.task.cancel();
        harness.motor.step(0);

        expectOverhead(harness);
    });
});
