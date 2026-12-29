import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { ContextSource } from '../../../../assets/game/brain/behaviour';
import { Clock } from '../../../../assets/game/clock/clock';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import {
    airlinerFlight,
    placeOf,
    type Flight,
} from '../../../../assets/game/sky/flight';
import {
    airliners,
    type PlanesOptions,
} from '../../../../assets/game/sky/airliners';
import { pass } from '../clock/pass';

afterEach(() => {
    document.body.innerHTML = '';
});

const sky = { width: 1000, clear: 100 };
// With no chance in it: the first after 50 s, and the next 120 s after it.
const FIRST = 50_000;
const EVERY = 120_000;

interface Setup {
    clock: Clock;
    events: EventBus<GameEvents>;
    random: Mock<() => number>;
    passing: Mock;
    stop: () => void;
    seen: ContextSource;
    planes: () => HTMLElement[];
}

const setup = (over: Partial<PlanesOptions> = {}): Setup => {
    const air = document.createElement('div');
    document.body.append(air);
    const clock = new Clock();
    const events = new EventBus<GameEvents>();
    const random = vi.fn(() => 0);
    const passing = vi.fn();
    events.on('airliner.passing', passing);
    const { source, stop } = airliners({
        air,
        sky: () => sky,
        events,
        clock,
        random,
        still: false,
        ...over,
    });
    return {
        clock,
        events,
        random,
        passing,
        stop,
        seen: source,
        planes: () => [...document.querySelectorAll<HTMLElement>('.airliner')],
    };
};

const flight = (turn: number, seed = 0): Flight =>
    airlinerFlight(sky, { seed, turn });
const start = (turn: number, seed = 0): string => {
    const { from } = flight(turn, seed);
    return `${from.x.toFixed(1)}px ${from.y.toFixed(1)}px`;
};
const starts = (planes: HTMLElement[]): string[] =>
    planes.map(({ style }) => style.getPropertyValue('--from'));

describe('the airliners', () => {
    it('come one after the other, each on its own way, and leave nothing behind', () => {
        const { clock, planes } = setup();

        pass(clock, FIRST - 1);
        expect(planes()).toEqual([]);
        pass(clock, 1);
        expect(starts(planes())).toEqual([start(0)]);

        const whole = Math.floor(flight(0).ms);
        pass(clock, whole);
        expect(planes()).toHaveLength(1);
        pass(clock, 1);
        expect(planes()).toEqual([]);

        pass(clock, EVERY - whole - 1);
        expect(starts(planes())).toEqual([start(1)]);
    });

    it('have their art and their lights, port on the left of where they head', () => {
        const { clock, planes } = setup();
        pass(clock, FIRST);

        const [plane] = planes();
        expect(plane?.querySelector('svg .airframe .fuselage')).not.toBeNull();
        expect(plane?.querySelector('svg .contrail')).not.toBeNull();
        const lamps = [...(plane?.querySelectorAll('i') ?? [])].map((lamp) => [
            lamp.dataset.lamp,
            lamp.style.getPropertyValue('--x'),
            lamp.style.getPropertyValue('--y'),
        ]);
        expect(lamps).toEqual([
            ['port', '33%', '4%'],
            ['starboard', '33%', '96%'],
            ['beacon', '58%', '50%'],
            ['strobe', '4%', '50%'],
        ]);
    });

    it('are told of once, well in sight, and where they are while they are there', () => {
        const { clock, passing, seen } = setup();
        expect(seen()).toEqual({});
        pass(clock, FIRST);
        expect(seen()).toEqual({ airliner: placeOf(flight(0), 0) });

        const { ms } = flight(0);
        pass(clock, Math.floor(ms * 0.3));
        expect(passing).not.toHaveBeenCalled();
        pass(clock, 1);
        expect(passing).toHaveBeenCalledTimes(1);
        expect(seen().airliner?.x).toBeCloseTo(
            placeOf(flight(0), Math.ceil(ms * 0.3) / ms).x,
        );

        pass(clock, Math.ceil(ms * 0.7));
        expect(passing).toHaveBeenCalledTimes(1);
        expect(seen()).toEqual({});
    });

    it('wake the game as they come, as they are in sight and once gone, and no more', () => {
        const { clock } = setup();
        expect(clock.next()).toBe(FIRST);
        pass(clock, FIRST);

        const { ms } = flight(0);
        expect(clock.next()).toBeCloseTo(FIRST + ms * 0.3);
        pass(clock, Math.ceil(ms * 0.3));
        expect(clock.next()).toBeCloseTo(FIRST + ms);
        pass(clock, Math.ceil(ms * 0.7) + 1);
        expect(clock.next()).toBe(FIRST + EVERY);
    });

    it('follow a seed of the page, and come when chance says', () => {
        const { clock, planes } = setup({ random: () => 0.5 });

        pass(clock, 62_499);
        expect(planes()).toEqual([]);
        pass(clock, 1);

        expect(starts(planes())).toEqual([start(0, 0.5)]);
    });
});

describe('an airliner the director sends', () => {
    it('is the next one of the page, or the one of the seed and the turn it gives', () => {
        const { events, planes } = setup();

        events.emit('plane.wished', { kind: 'airliner' });
        expect(starts(planes())).toEqual([start(0)]);

        events.emit('plane.wished', { kind: 'airliner', seed: 0.9, turn: 3 });
        expect(starts(planes())).toEqual([start(3, 0.9)]);

        events.emit('plane.wished', { kind: 'airliner', turn: 3 });
        expect(starts(planes())).toEqual([start(1)]);
        events.emit('plane.wished', { kind: 'airliner', seed: 0.9 });
        expect(starts(planes())).toEqual([start(2)]);
    });

    it('takes the place of the one in the sky, which is no longer told of', () => {
        const { events, clock, passing, planes } = setup();
        const wish = { kind: 'airliner', seed: 0, turn: 0 } as const;
        events.emit('plane.wished', wish);
        const { ms } = flight(0);
        pass(clock, ms * 0.2);
        events.emit('plane.wished', wish);

        pass(clock, ms * 0.2);
        expect(passing).not.toHaveBeenCalled();
        pass(clock, ms * 0.11);
        expect(passing).toHaveBeenCalledTimes(1);
        pass(clock, ms * 0.6);
        expect(planes()).toHaveLength(1);
    });
});

describe('a page measured again', () => {
    it('ends the one in the sky, whose way was that of the old size', () => {
        const { clock, events, passing, planes, seen } = setup();
        events.emit('page.measured', undefined);
        pass(clock, FIRST);

        events.emit('page.measured', undefined);

        expect(planes()).toEqual([]);
        expect(seen()).toEqual({});
        expect(clock.next()).toBe(FIRST + EVERY);
        pass(clock, EVERY);
        expect(passing).not.toHaveBeenCalled();
        expect(starts(planes())).toEqual([start(1)]);
    });
});

describe('no airliner', () => {
    it.each<[string, Partial<PlanesOptions>]>([
        ['under reduced motion', { still: true }],
        ['on a page without a sky', { air: null }],
    ])('comes %s, and no chance is drawn', (_, over) => {
        const { clock, events, random, planes, seen, stop } = setup(over);

        events.emit('plane.wished', { kind: 'airliner' });

        expect(clock.next()).toBeUndefined();
        expect(random).not.toHaveBeenCalled();
        expect(planes()).toEqual([]);
        expect(seen()).toEqual({});
        expect(stop).not.toThrow();
    });

    it('is left once it is stopped, in the sky or to come', () => {
        const { clock, events, planes, stop } = setup();
        pass(clock, FIRST);

        stop();

        expect(planes()).toEqual([]);
        expect(clock.next()).toBeUndefined();
        events.emit('plane.wished', { kind: 'airliner' });
        expect(planes()).toEqual([]);
        expect(setup().stop).not.toThrow();
    });
});
