import type { EventBus } from '../events/event_bus';
import type { GameEvents, Point } from '../events/game_events';
import type { Listening } from './listening';

export interface MonkeyCigarette {
    // The cigarette is lit in his mouth: it can be lost.
    readonly hasCigarette: boolean;
    // Where the one he dropped lies; absent while he has it in his mouth.
    readonly cigarette?: Point;
    // The visitor has the dropped cigarette in hand.
    readonly cigaretteHeld: boolean;
    // He can't get it: held higher than he jumps, or up on the page with no way there.
    readonly cigaretteOutOfReach: boolean;
    // It lies on a piece of the page, higher than his arm goes from the road.
    readonly cigaretteUp: boolean;
    // It has lain still for a moment.
    readonly cigaretteStill: boolean;
}

declare module '../brain/behaviour' {
    interface ContextFields extends MonkeyCigarette {
        // Time for the next sneeze (it never comes in the first interval).
        readonly sneezeDue: boolean;
        // The last cigarette he lost was taken right from him, and so was one shortly before.
        readonly robbedAgain: boolean;
        // He said, as he took it back, that he goes and smokes it elsewhere, and nothing sent him to another place.
        readonly saidHeLeaves: boolean;
    }
}

// A sneeze comes every 45 to 75 s, from the prototype.
export const SNEEZE_LEAST = 45_000;
export const SNEEZE_SPREAD = 30_000;

// A cigarette at `cigarette` is within `reach` of the top of the head at `head`: the snatch's
// distance, for the search that asks for it and the jump that ends on it.
export const withinReach = (
    cigarette: Point,
    head: Point,
    reach: number,
): boolean => Math.hypot(cigarette.x - head.x, cigarette.y - head.y) < reach;

// Beside him, he takes it from there at arm's length, in his own px, as all that follows.
export const ARM = 60;
// Farther down than this from the top of his head, it lies on something under him: at his feet, the edge may
// round off under it.
export const UNDERFOOT = 95;

// It lies on what he stands on, the top of his head being at `head`.
export const isLevel = (cigarette: Point, head: Point): boolean =>
    cigarette.y >= head.y && cigarette.y <= head.y + UNDERFOOT;

// How far over his head, up on a piece, his hand still takes it: the snatch's.
const OVER = 30;

// It lies on the page within his arm of him, up there.
export const isAtArm = (cigarette: Point, head: Point): boolean =>
    Math.abs(cigarette.x - head.x) <= ARM &&
    cigarette.y >= head.y - OVER &&
    cigarette.y <= head.y + UNDERFOOT;

// When he sneezes: once its interval has run out. Every loss, a sneeze's included, starts a new one.
export const sneezes = (
    events: EventBus<GameEvents>,
    now: () => number,
    random: () => number,
): Listening => {
    const next = (): number => now() + SNEEZE_LEAST + random() * SNEEZE_SPREAD;
    let sneezeAt = next();
    return {
        source: () => ({ sneezeDue: now() >= sneezeAt }),
        stop: events.on('cig.lost', () => {
            sneezeAt = next();
        }),
    };
};

// Taken from him twice within this long, it is too much.
const ROBBED_WITHIN = 60_000;

// How the visitor teases him with it. One he loses by himself is no theft, and has him forget nothing.
export const thefts = (
    events: EventBus<GameEvents>,
    now: () => number,
): Listening => {
    let last = -Infinity;
    let robbedAgain = false;
    let saidHeLeaves = false;
    const stops = [
        events.on('cig.lost', ({ cause }) => {
            const isTheft = cause === 'taken';
            robbedAgain = isTheft && now() - last <= ROBBED_WITHIN;
            last = isTheft ? now() : last;
            saidHeLeaves = false;
        }),
        events.on('line.said', ({ key }) => {
            saidHeLeaves ||= key === 'fedUp';
        }),
        events.on('climb.wished', () => {
            saidHeLeaves = false;
        }),
    ];
    return {
        source: () => ({ robbedAgain, saidHeLeaves }),
        stop: (): void => {
            for (const stop of stops) {
                stop();
            }
        },
    };
};
