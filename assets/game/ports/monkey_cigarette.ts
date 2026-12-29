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
    }
}

// A sneeze comes every 45 to 75 s, from the prototype.
export const SNEEZE_LEAST = 45_000;
export const SNEEZE_SPREAD = 30_000;

// A cigarette at `cigarette` is within `reach` px of the top of the head at `head`: the snatch's
// distance, for the search that asks for it and the jump that ends on it.
export const withinReach = (
    cigarette: Point,
    head: Point,
    reach: number,
): boolean => Math.hypot(cigarette.x - head.x, cigarette.y - head.y) < reach;

// Beside him, he takes it from there at arm's length.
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
