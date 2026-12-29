import type { ClockView } from '../clock/clock';
import type { EventBus } from '../events/event_bus';
import type { GameEvents } from '../events/game_events';
import { stopAll, type Listening } from '../ports/listening';
import data from './air_traffic.json';
import art from './airliner.svg?raw';
import { draw, nowAndThen } from './crossing';
import {
    airlinerFlight,
    placeOf,
    type Flight,
    type OpenSky,
    type Turn,
} from './flight';

export interface PlanesOptions {
    // The slot of the sky they fly in: a page without one has none.
    air: HTMLElement | null;
    sky: () => OpenSky;
    events: EventBus<GameEvents>;
    clock: ClockView;
    random: () => number;
    // Nothing crosses the sky: under reduced motion.
    still: boolean;
}

const { lamps, seen } = data.airliner;

const lit = (element: HTMLElement): HTMLElement => {
    for (const [name, { x, y }] of Object.entries(lamps)) {
        const lamp = document.createElement('i');
        lamp.dataset.lamp = name;
        lamp.style.setProperty('--x', `${String(x)}%`);
        lamp.style.setProperty('--y', `${String(y)}%`);
        element.append(lamp);
    }
    return element;
};

// The airliners, high over the page: when each comes, its element while it is there, and where it is
// for who looks up. Each costs the loop a wake as it comes, is well in sight, and is gone.
export const airliners = ({
    air,
    sky,
    events,
    clock,
    random,
    still,
}: PlanesOptions): Listening => {
    if (!air || still) {
        return { source: () => ({}), stop: (): void => undefined };
    }
    const own: Turn = { seed: random(), turn: 0 };
    let crossing:
        { flight: Flight; since: number; end: () => void } | undefined;
    const end = (): void => {
        crossing?.end();
    };
    // The last one that came is the one to look at: two only meet when the director sends one.
    const launch = (turn: Turn): void => {
        end();
        const flight = airlinerFlight(sky(), turn);
        const element = lit(draw('airliner', art, flight));
        air.append(element);
        const leave = [
            clock.after(flight.ms * seen, () => {
                events.emit('airliner.passing', undefined);
            }),
            clock.after(flight.ms, end),
        ];
        crossing = {
            flight,
            since: clock.now(),
            end: (): void => {
                stopAll(leave)();
                element.remove();
                crossing = undefined;
            },
        };
    };
    const next = (): void => {
        launch({ ...own });
        own.turn++;
    };
    return {
        source: () =>
            crossing
                ? {
                      airliner: placeOf(
                          crossing.flight,
                          (clock.now() - crossing.since) / crossing.flight.ms,
                      ),
                  }
                : {},
        stop: stopAll([
            nowAndThen(clock, random, data.airliner, next),
            events.on('plane.wished', ({ seed, turn }) => {
                if (seed === undefined || turn === undefined) {
                    next();
                } else {
                    launch({ seed, turn });
                }
            }),
            // Its way was drawn for the page as it was.
            events.on('page.measured', end),
            end,
        ]),
    };
};
