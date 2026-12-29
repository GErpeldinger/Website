import { stopAll, type Listening } from '../ports/listening';
import data from './air_traffic.json';
import art from './airliner.svg?raw';
import { draw, fly, type PlanesOptions } from './crossing';
import { airlinerFlight, placeOf, type Flight } from './flight';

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

// The airliners, high over the page: the element of each while it is there, and where it is for who
// looks up. Each costs the loop a wake as it comes, is well in sight, and is gone.
export const airliners = (options: PlanesOptions): Listening => {
    const { air, sky, events, clock, still } = options;
    if (!air || still) {
        return { source: () => ({}), stop: (): void => undefined };
    }
    let crossing:
        { flight: Flight; since: number; end: () => void } | undefined;
    const end = (): void => {
        crossing?.end();
        crossing = undefined;
    };
    const stop = fly(options, 'airliner', (turn) => {
        // The last one that came is the one to look at: two only meet when the director sends one.
        end();
        const flight = airlinerFlight(sky(), turn);
        const element = lit(draw('airliner', art, flight));
        air.append(element);
        crossing = {
            flight,
            since: clock.now(),
            end: stopAll([
                clock.after(flight.ms * seen, () => {
                    events.emit('airliner.passing', undefined);
                }),
                clock.after(flight.ms, end),
                (): void => {
                    element.remove();
                },
            ]),
        };
    });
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
        // Its way was drawn for the page as it was.
        stop: stopAll([stop, events.on('page.measured', end), end]),
    };
};
