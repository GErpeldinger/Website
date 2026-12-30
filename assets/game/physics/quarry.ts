import type { EventBus } from '../events/event_bus';
import type { GameEvents, Point } from '../events/game_events';
import type { Climb } from './climb';
import type { DroppedCigarette } from './dropped_cigarette';
import { isBeyond } from './holds';
import type { MonkeyBody } from './monkey_body';

// It lies still once it has stayed this near a point, in px of the page, for this many steps.
const STAYS = 40;
const STILL = 30;
// He works out the ways to it no more often than this, in steps, while the page changes.
const LOOKS = 30;
// A way that takes longer is none, in seconds.
const TOO_LONG = 12;
// The visitor has taken it away from him so many times while he climbed to it: he loses patience.
const MISSES = 3;

export interface QuarryOptions {
    events: EventBus<GameEvents>;
    cigarette: Pick<
        DroppedCigarette,
        'held' | 'isOutOfArm' | 'isTooHigh' | 'view'
    >;
    climb: Pick<Climb, 'version' | 'way' | 'wayFrom'>;
    monkey: () => MonkeyBody | undefined;
}

interface Known {
    readonly version: number;
    readonly at: Point;
    // He was up on the page.
    readonly up: boolean;
    readonly has: boolean;
}

// The cigarette he goes after: whether it stays where it is, and whether he has a way to it. The one answer to
// that, for his search, for super-monkey and for the page, which says so when it lasts.
export class Quarry {
    readonly #options: QuarryOptions;
    #anchor: Point | undefined;
    #still = 0;
    #misses = 0;
    #isSaid = false;
    #known: Known | undefined;
    #age = LOOKS;

    constructor(options: QuarryOptions) {
        this.#options = options;
    }

    // After each step of the engine.
    step(): void {
        const { cigarette } = this.#options;
        const view = cigarette.view();
        this.#age++;
        if (!view) {
            this.#anchor = undefined;
            this.#misses = 0;
            this.#isSaid = false;
            this.#known = undefined;
        } else if (
            cigarette.held ||
            !this.#anchor ||
            isBeyond(view, this.#anchor, STAYS)
        ) {
            this.#anchor = { x: view.x, y: view.y };
            this.#still = 0;
        } else {
            this.#still++;
        }
        if (this.#misses >= MISSES && !this.#isSaid) {
            this.#isSaid = true;
            this.#options.events.emit('cig.withheld', undefined);
        }
    }

    // Where it lies, once it lies still.
    get lies(): Point | undefined {
        return this.#still >= STILL && !this.#options.cigarette.held
            ? this.#options.cigarette.view()
            : undefined;
    }

    // It is up on the page, higher than his arm goes from the road.
    get isUp(): boolean {
        return this.#options.cigarette.isOutOfArm;
    }

    // Held higher than he jumps, or up there with no way to it, or the visitor plays with him.
    get isOutOfReach(): boolean {
        const { cigarette } = this.#options;
        if (cigarette.held) {
            return cigarette.isTooHigh;
        }
        return this.isUp && (this.#misses >= MISSES || !this.#hasWay);
    }

    // It went elsewhere while he climbed to it. Said after the next step: he is in the middle of a move here, and
    // who hears it may cut him.
    miss(): void {
        this.#misses++;
    }

    get #hasWay(): boolean {
        const known = this.#known;
        if (known && this.#age < LOOKS) {
            return known.has;
        }
        const at = this.#options.cigarette.view();
        if (!at) {
            return true;
        }
        const { climb, monkey } = this.#options;
        const { version } = climb;
        const him = monkey();
        // Between two holds nothing changes: from under him in the air, the way would look longer.
        const isAloft = !him?.grounded && !him?.hanging;
        const up = isAloft ? known?.up === true : !him.onFloor;
        const isOld =
            known?.version !== version ||
            known.up !== up ||
            isBeyond(known.at, at, STAYS);
        if (known && !isOld) {
            return known.has;
        }
        this.#age = 0;
        const has = this.#looks({ x: at.x, y: at.y }, up);
        this.#known = { version, at: { x: at.x, y: at.y }, up, has };
        return has;
    }

    // From the road under him, or from where he is up there.
    #looks(at: Point, up: boolean): boolean {
        const { climb, monkey } = this.#options;
        const him = monkey();
        const goal = { reach: at };
        // Behind the page, he is on his way from the road.
        const ways = him
            ? [
                  climb.wayFrom(him.position.x, goal),
                  ...(up && !him.away
                      ? [climb.way(goal, { hurries: true })]
                      : []),
              ]
            : [];
        // On his way already, he doesn't give it up for a second more.
        return ways.some((way) => way && (up || way.seconds <= TOO_LONG));
    }
}
