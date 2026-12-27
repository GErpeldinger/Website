import type { TimeOfDay } from '../../sky/schedule';
import { lerp } from './vector';

// What the time of day changes in the projection. All of it was chosen by eye.
export interface Look {
    // From 0 to 1, how much the windows and the lamps are on.
    night: number;
    power: number;
    // The haze that the drone puts behind its own picture: a color and how thick it is.
    veil: readonly [red: number, green: number, blue: number, thick: number];
    // Light added to a bright sky vanishes: how much a stroke covers the sky too, and how densely.
    over: number;
    dense: number;
}

export const looks: Record<TimeOfDay, Look> = {
    night: { night: 1, power: 1.05, veil: [0, 0, 0, 0], over: 0, dense: 1 },
    dusk: {
        night: 1,
        power: 1.15,
        veil: [0.05, 0.07, 0.2, 0.7],
        over: 0.6,
        dense: 1.35,
    },
    day: {
        night: 0,
        power: 1.15,
        veil: [0.02, 0.17, 0.34, 0.74],
        over: 0.6,
        dense: 1.45,
    },
};

// The amount of color in the picture, from the cyan of the light alone to every color in full, and
// the hint of their own color that the walls take.
export const COLOR = 0.75;
export const WALLS = 0.2;

export const blend = (from: Look, to: Look, t: number): Look => ({
    night: lerp(from.night, to.night, t),
    power: lerp(from.power, to.power, t),
    veil: [
        lerp(from.veil[0], to.veil[0], t),
        lerp(from.veil[1], to.veil[1], t),
        lerp(from.veil[2], to.veil[2], t),
        lerp(from.veil[3], to.veil[3], t),
    ],
    over: lerp(from.over, to.over, t),
    dense: lerp(from.dense, to.dense, t),
});

// The light of the cone: a glimmer in the lens at first, full before the picture is all there.
export const beamOf = (reveal: number, power: number): number =>
    Math.min(1, 0.12 + 1.15 * reveal) * power;

// How settled the picture is, in the last quarter of its arrival: surfaces then hide what is behind.
export const settledOf = (reveal: number): number =>
    Math.max(0, (reveal - 0.75) * 4);
