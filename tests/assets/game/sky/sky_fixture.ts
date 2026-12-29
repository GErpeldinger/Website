import { onTestFinished, vi, type Mock } from 'vitest';
import { Clock } from '../../../../assets/game/clock/clock';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import type { PlanesOptions } from '../../../../assets/game/sky/crossing';
import type { Flight } from '../../../../assets/game/sky/flight';

export const sky = { width: 1000, clear: 100, top: 0, height: 800 };

export interface Sky {
    options: PlanesOptions;
    clock: Clock;
    events: EventBus<GameEvents>;
    random: Mock<() => number>;
    // The planes in the sky, of the class given.
    planes: (name: string) => HTMLElement[];
    heard: (name: keyof GameEvents) => Mock;
}

// A slot of the sky on a clock the test runs, with no chance in it: the first wait is the shortest.
export const openSky = (over: Partial<PlanesOptions> = {}): Sky => {
    const air = document.createElement('div');
    document.body.append(air);
    onTestFinished(() => {
        air.remove();
    });
    const clock = new Clock();
    const events = new EventBus<GameEvents>();
    const random = vi.fn(() => 0);
    return {
        options: {
            air,
            sky: () => sky,
            events,
            clock,
            random,
            still: false,
            ...over,
        },
        clock,
        events,
        random,
        planes: (name) => [...air.querySelectorAll<HTMLElement>(`.${name}`)],
        heard: (name): Mock => {
            const listener = vi.fn();
            events.on(name, listener);
            return listener;
        },
    };
};

// Where these start from, as the stylesheet is told.
export const starts = (planes: HTMLElement[]): string[] =>
    planes.map(({ style }) => style.getPropertyValue('--from'));
export const startOf = ({ from }: Flight): string =>
    `${from.x.toFixed(1)}px ${from.y.toFixed(1)}px`;
