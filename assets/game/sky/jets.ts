import { stopAll } from '../ports/listening';
import data from './air_traffic.json';
import { draw, fly, type PlanesOptions } from './crossing';
import { jetPass, placeOf } from './flight';
import art from './jet.svg?raw';

export interface JetsOptions extends PlanesOptions {
    // They fly by day only.
    isDay: () => boolean;
}

// The fighter jets, low and fast: their elements while they are there, and the moment they are over the
// page. What that does to the page is not theirs (`rumble.ts`). Returns what ends them.
export const jets = (options: JetsOptions): (() => void) => {
    const { air, sky, events, clock, still, isDay } = options;
    if (!air || still) {
        return (): void => undefined;
    }
    let end = (): void => undefined;
    const stop = fly(
        options,
        'jet',
        (turn) => {
            end();
            const { jets: flights, over } = jetPass(sky(), turn);
            const [leader] = flights;
            end = stopAll([
                clock.after(leader.ms * over, () => {
                    events.emit('jet.passing', { at: placeOf(leader, over) });
                }),
                ...flights.flatMap((flight, place) => {
                    const element = draw('jet', art, flight);
                    const late = place * data.jet.wingman.after;
                    element.style.animationDelay = `${String(late)}ms`;
                    air.append(element);
                    const remove = (): void => {
                        element.remove();
                    };
                    return [clock.after(flight.ms + late, remove), remove];
                }),
            ]);
        },
        isDay,
    );
    return stopAll([
        stop,
        (): void => {
            end();
        },
    ]);
};
