import { STEP, type Course, type Shown } from '../physics/world';
import type { Pace } from '../ports/monkey';
import type { Place, RestPose, Spot } from '../ports/scenery';

// Pixels of the road per 60 Hz step. Far away nobody can measure his steps, and at the pace of the
// road the end of the garden would be 8 s away: he covers it a little faster, and much faster when called.
const SPEEDS: Record<Pace, number> = { walk: 5, run: 15, chase: 15 };
// How long he takes to sit down or to get up, in ms, and how high he hops for it, in his own px.
const SETTLE_MS = 260;
const HOP = 14;
// How far his soles hang under what he rests on, in his own px.
const HANG: Record<RestPose, number> = { sit: 17 };

const between = (from: Spot, to: Spot, t: number): Spot => ({
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
    size: from.size + (to.size - from.size) * t,
    z: from.z + (to.z - from.z) * t,
});

// To a seat: along the way there, then onto it.
export const toPlace = (place: Place): Course => ({
    parts: 2,
    stepsOf: (leg, pace): number =>
        leg === 0 ? place.length / SPEEDS[pace] : SETTLE_MS / STEP,
    at: (part): Shown => {
        if (part <= 1) {
            return { ...place.at(part), walks: true };
        }
        const settled = part - 1;
        const { pose, rest } = place;
        const spot = between(place.at(1), rest, settled);
        const lift = HOP * Math.sin(Math.PI * settled) - HANG[pose] * settled;
        return { ...spot, y: spot.y - lift * spot.size, pose };
    },
});
