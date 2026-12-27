import type { Clock } from '../../../../assets/game/clock/clock';

// Lets `ms` go by in ticks the clock accepts: it cuts one longer than 250 ms short.
export const pass = (clock: Clock, ms: number): void => {
    for (let left = ms; left > 0; left -= 250) {
        clock.tick(Math.min(250, left));
    }
};
