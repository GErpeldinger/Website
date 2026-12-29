import { stopAll, type Listening } from '../ports/listening';
import { airliners } from './airliners';
import type { PlanesOptions } from './crossing';
import { jets } from './jets';
import { rumble, type RumbleOptions } from './rumble';

export interface SkyOptions
    extends
        Omit<PlanesOptions, 'air'>,
        Omit<RumbleOptions, 'events' | 'random'> {
    // No jet either on a weak device.
    calm: boolean;
}

const slot = (name: string): HTMLElement | null =>
    document.querySelector<HTMLElement>(`[data-air="${name}"]`);

const isDay = (): boolean =>
    document.documentElement.dataset.timeOfDay === 'day';

// Everything that flies over the page, in the slots its sky leaves (templates/partials/sky.html.twig).
export const planes = ({ calm, ...options }: SkyOptions): Listening => {
    const { source, stop } = airliners({ ...options, air: slot('high') });
    const low = slot('low');
    return {
        source,
        stop: stopAll([
            stop,
            jets({ ...options, air: low, still: calm, isDay }),
            // Nothing to shake the page where none can fly.
            ...(calm || !low ? [] : [rumble(options)]),
        ]),
    };
};
