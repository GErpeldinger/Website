import type { Point } from '../events/game_events';
import { arcHeight, arcTime } from './arc';

// How long it takes to stand up, then each bound on the way, in ms.
const STAND = 240;
const BOUND = 200;
// How far it rises as it stands up and in a bound, in px.
const START = 14;
const HIGH = 34;
// One bound for each this many px across, and so many at most: the last leap covers the rest.
const STRIDE = 150;
const MOST = 4;

const wave = (part: number): number => Math.sin(part * Math.PI);

// `stood` is the y of its centre once it stands where it lay.
interface Trip {
    from: Point;
    home: Point;
    stood: number;
}

const boundsOf = ({ from, home }: Trip): number =>
    Math.min(MOST, Math.floor(Math.abs(home.x - from.x) / STRIDE));

// How long a piece takes to stand up, hop towards its home and leap into it.
export const hopTime = (trip: Trip): number =>
    STAND + boundsOf(trip) * BOUND + arcTime(trip.stood, trip.home.y);

// How much of the way across it has gone after `ms`, its y, and how far it is upright (0 to 1).
export const hopAt = (
    trip: Trip,
    ms: number,
): { part: number; y: number; upright: number } => {
    const { from, home, stood } = trip;
    if (Math.floor(ms / STAND) === 0) {
        const upright = ms / STAND;
        return {
            part: 0,
            y: from.y + (stood - from.y) * upright - START * wave(upright),
            upright,
        };
    }
    const hopping = ms - STAND;
    const part = hopping / (hopTime(trip) - STAND);
    const bounds = boundsOf(trip);
    return {
        part,
        y:
            Math.floor(hopping / BOUND) < bounds
                ? stood - HIGH * wave((hopping % BOUND) / BOUND)
                : arcHeight(stood, home.y, hopping - bounds * BOUND),
        upright: 1,
    };
};
