import { describe, expect, it, vi, type Mock } from 'vitest';
import { Clock } from '../../../../assets/game/clock/clock';
import type { PlaneKind } from '../../../../assets/game/events/game_events';
import { draw, fly } from '../../../../assets/game/sky/crossing';
import { pass } from '../clock/pass';
import { openSky, type Sky } from './sky_fixture';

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

describe('launching the planes of a kind', () => {
    // The airliners' times: 50 to 75 s, then every 120 to 240 s.
    const flying = (
        random: () => number = (): number => 0,
        may?: () => boolean,
    ): Sky & { launch: Mock; end: () => void } => {
        const opened = openSky({ random });
        const launch = vi.fn();
        const end = fly(opened.options, 'airliner', launch, may);
        return { ...opened, launch, end };
    };

    it('sends the first after its wait, then each after another, on the way of its turn', () => {
        // The seed, then the waits.
        const rolls = [0.3, 0.5, 0, 1];
        const { clock, launch } = flying(() => rolls.shift() ?? 0);

        pass(clock, 62_499);
        expect(launch).not.toHaveBeenCalled();
        pass(clock, 1);
        expect(launch.mock.calls).toEqual([[{ seed: 0.3, turn: 0 }]]);

        pass(clock, 119_999);
        expect(launch).toHaveBeenCalledTimes(1);
        pass(clock, 1);
        expect(launch).toHaveBeenLastCalledWith({ seed: 0.3, turn: 1 });

        pass(clock, 239_999);
        expect(launch).toHaveBeenCalledTimes(2);
        pass(clock, 1);
        expect(launch).toHaveBeenLastCalledWith({ seed: 0.3, turn: 2 });
    });

    it('sends one after a long absence, not one for each time missed', () => {
        const clock = new Clock({ maxStep: 1_000_000 });
        const { options } = openSky({ clock });
        const launch = vi.fn();
        fly(options, 'airliner', launch);

        clock.tick(900_000);

        expect(launch).toHaveBeenCalledTimes(1);
    });

    it('lets go the turn of one that may not fly when it is due, for the next to take', () => {
        let may = false;
        const { clock, launch } = flying(undefined, () => may);

        pass(clock, 50_000);
        expect(launch).not.toHaveBeenCalled();
        may = true;
        pass(clock, 120_000);
        expect(launch.mock.calls).toEqual([[{ seed: 0, turn: 0 }]]);
    });

    it('sends those the director wants: the next, or that of a seed and a turn', () => {
        const { events, launch } = flying();
        const wish = (over: object, kind: PlaneKind = 'airliner'): unknown => {
            launch.mockClear();
            events.emit('plane.wished', { kind, ...over });
            return launch.mock.calls[0]?.[0];
        };

        expect(wish({})).toEqual({ seed: 0, turn: 0 });
        expect(wish({ seed: 0.9, turn: 3 })).toEqual({ seed: 0.9, turn: 3 });
        expect(wish({ turn: 3 })).toEqual({ seed: 0, turn: 1 });
        expect(wish({ seed: 0.9 })).toEqual({ seed: 0, turn: 2 });
        expect(wish({}, 'jet')).toBeUndefined();
    });

    it('sends the director none that may not fly', () => {
        const { events, launch } = flying(undefined, () => false);

        events.emit('plane.wished', { kind: 'airliner' });
        events.emit('plane.wished', { kind: 'airliner', seed: 1, turn: 1 });

        expect(launch).not.toHaveBeenCalled();
    });

    it('is ended before its first, and between two', () => {
        const before = flying();
        before.end();
        expect(before.clock.next()).toBeUndefined();

        const { clock, events, launch, end } = flying();
        pass(clock, 50_000);
        end();
        events.emit('plane.wished', { kind: 'airliner' });
        expect(launch).toHaveBeenCalledTimes(1);
        expect(clock.next()).toBeUndefined();
    });
});
