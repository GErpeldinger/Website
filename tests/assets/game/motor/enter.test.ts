import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import type {
    ExitSide,
    Point,
} from '../../../../assets/game/events/game_events';
import { put, setup } from './motor_fixture';

describe('coming back into the page', () => {
    // Where he is once he entered by `from`, having gone as far as `out`.
    const entered = (from: ExitSide, out: Point): Point => {
        const { monkey, ask } = setup();
        put(monkey, out);
        ask({ type: 'enter', from });
        return monkey.position;
    };

    it('puts him under the top at his own x, upright and still', () => {
        const harness = setup();
        put(harness.monkey, { x: 400, y: -300 }, { x: 4, y: -20 });
        Body.setAngle(harness.monkey.body, 1);

        const enter = harness.ask({ type: 'enter', from: 'top' });

        expect(enter.outcomes).toEqual(['done']);
        expect(harness.monkey.position).toEqual({ x: 400, y: 45 });
        expect(harness.monkey.body.velocity).toEqual({ x: 0, y: 0 });
        expect(harness.monkey.angle).toBe(0);
    });

    it.each([
        [-500, 30],
        [30, 30],
        [970, 970],
        [1500, 970],
    ])('clamps his x into the page: from %d to %d', (out, x) => {
        expect(entered('top', { x: out, y: -300 }).x).toBe(x);
    });

    it('puts him on the floor just inside the edge he went by', () => {
        const under = { x: -500, y: 900 };

        expect(entered('left', under)).toEqual({ x: 30, y: 665 });
        expect(entered('right', under)).toEqual({ x: 970, y: 665 });
    });

    it('falls in from the top and lands on his feet', () => {
        const harness = setup();
        Body.setPosition(harness.monkey.body, { x: 400, y: -300 });
        harness.ask({ type: 'enter', from: 'top' });

        harness.until(() => harness.monkey.grounded, 600);

        expect(harness.monkey.grounded).toBe(true);
        expect(harness.monkey.position.y).toBeGreaterThan(655);
    });

    it('cuts a walk and stops it', () => {
        const harness = setup();
        const walk = harness.ask({ type: 'walk', x: 800 });
        harness.frame(5);

        const enter = harness.ask({ type: 'enter', from: 'right' });

        expect(walk.outcomes).toEqual(['failed']);
        expect(enter.outcomes).toEqual(['done']);
        expect(harness.monkey.destination).toBeUndefined();
    });
});
