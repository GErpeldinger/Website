import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import type {
    ExitSide,
    Point,
} from '../../../../assets/game/events/game_events';
import { put, setup, spec, TWICE } from './motor_fixture';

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

    it('puts him clear of a notch', () => {
        const from = (side: ExitSide): number => {
            const { monkey, ask } = setup({
                bounds: { width: 1000, floor: 700, inset: 47 },
            });
            put(monkey, { x: -500, y: -300 });
            ask({ type: 'enter', from: side });
            return monkey.position.x;
        };

        expect(from('top')).toBe(77);
        expect(from('left')).toBe(77);
        expect(from('right')).toBe(923);
    });

    // Else he would be up there again, his head out of the page, and again.
    it('has him fall past the piece he stood on, too near the top', () => {
        const { monkey, ask, frame } = setup({
            specs: [spec(1, 500, 55, { height: 60, width: 200 })],
        });
        put(monkey, { x: 500, y: -10 });
        frame(5);
        expect(monkey.position.y).toBeLessThan(0);

        ask({ type: 'enter', from: 'top' });
        frame(120);

        expect(monkey.onFloor).toBe(true);
    });

    it('takes his hands off the edge he hangs from', () => {
        const { world, monkey, ask, frame } = setup({
            specs: [spec(1, 500, 300)],
        });
        put(monkey, { x: 500, y: 280 + 44 });
        world.hangFor(5000);
        frame(2);
        expect(world.hang).toBe('hanging');

        ask({ type: 'enter', from: 'left' });
        frame(30);

        expect(world.hang).toBe('done');
        expect(monkey.position.x).toBeCloseTo(30, 0);
        expect(monkey.onFloor).toBe(true);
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
        const walk = harness.ask({ type: 'go', to: { x: 800 } });
        harness.frame(5);

        const enter = harness.ask({ type: 'enter', from: 'right' });

        expect(walk.outcomes).toEqual(['failed']);
        expect(enter.outcomes).toEqual(['done']);
        expect(harness.monkey.destination).toBeUndefined();
    });
});

it('puts him back whole and clear of the edges when he is twice as big', () => {
    const entered = (from: ExitSide): Point => {
        const { monkey, ask } = setup({ bounds: { ...TWICE, inset: 47 } });
        put(monkey, { x: from === 'top' ? 900 : -500, y: -300 });
        ask({ type: 'enter', from });
        return monkey.position;
    };
    expect(entered('top')).toEqual({ x: 900, y: 90 });
    expect(entered('left')).toEqual({ x: 107, y: 1330 });
    expect(entered('right')).toEqual({ x: 1893, y: 1330 });
});
