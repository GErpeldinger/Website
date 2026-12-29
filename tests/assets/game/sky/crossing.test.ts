import { describe, expect, it, vi } from 'vitest';
import { Clock } from '../../../../assets/game/clock/clock';
import { draw, nowAndThen } from '../../../../assets/game/sky/crossing';
import { pass } from '../clock/pass';

it('gives the stylesheet the art of a plane, its size, its way and its time', () => {
    const element = draw('airliner', '<svg></svg>', {
        size: 28.04,
        from: { x: -28, y: 12.345 },
        to: { x: 1291.26, y: 20 },
        course: -0.3333,
        ms: 31400.4,
    });

    expect(element.className).toBe('airliner');
    expect(element.innerHTML).toBe('<svg></svg>');
    const { style } = element;
    expect(style.getPropertyValue('--size')).toBe('28.0px');
    expect(style.getPropertyValue('--from')).toBe('-28.0px 12.3px');
    expect(style.getPropertyValue('--to')).toBe('1291.3px 20.0px');
    expect(style.getPropertyValue('--course')).toBe('-0.33deg');
    expect(style.animationDuration).toBe('31400ms');
});

describe('now and then', () => {
    const times = {
        first: { least: 1000, most: 2000 },
        every: { least: 3000, most: 5000 },
    };

    it('comes after its first wait, then after each of the others', () => {
        const clock = new Clock();
        const rolls = [0.5, 0, 1];
        const act = vi.fn();
        nowAndThen(clock, () => rolls.shift() ?? 0, times, act);

        pass(clock, 1499);
        expect(act).not.toHaveBeenCalled();
        pass(clock, 1);
        expect(act).toHaveBeenCalledTimes(1);

        pass(clock, 2999);
        expect(act).toHaveBeenCalledTimes(1);
        pass(clock, 1);
        expect(act).toHaveBeenCalledTimes(2);

        pass(clock, 4999);
        expect(act).toHaveBeenCalledTimes(2);
        pass(clock, 1);
        expect(act).toHaveBeenCalledTimes(3);
    });

    it('comes once after a long absence, not once for each time missed', () => {
        const clock = new Clock({ maxStep: 100_000 });
        const act = vi.fn();
        nowAndThen(clock, () => 0, times, act);

        clock.tick(60_000);

        expect(act).toHaveBeenCalledTimes(1);
    });

    it('is ended before its first time, and between two', () => {
        const clock = new Clock();
        const act = vi.fn();
        nowAndThen(clock, () => 0, times, act)();
        expect(clock.next()).toBeUndefined();

        const end = nowAndThen(clock, () => 0, times, act);
        pass(clock, 1000);
        end();
        expect(act).toHaveBeenCalledTimes(1);
        expect(clock.next()).toBeUndefined();
    });
});
