import type { Point } from '../events/game_events';

// In the air for this many steps before touching down counts as a fall.
const MIN_STEPS = 6;
// Sent flying faster than a hop, he tumbles until he has stood for this many steps.
const TUMBLE_SPEED = 10;
const SETTLE_STEPS = 10;

export interface Landing {
    // How fast he came down, in pixels per step.
    speed: number;
}

// His time off the ground: by his own jump or not, tumbling or not, and how he lands from it.
export class Airtime {
    #steps = 0;
    #fall = 0;
    #standing = 0;
    #tumbling = false;
    #leaping = false;
    #thrown = false;

    // Off the ground since the last step at least.
    get began(): boolean {
        return this.#steps > 0;
    }

    get isLong(): boolean {
        return this.#steps >= MIN_STEPS;
    }

    // Sent flying, and not on his feet again yet.
    get tumbling(): boolean {
        return this.#tumbling;
    }

    // By his own jump: fast, but he is not tumbling and its landing is no fall.
    get leaping(): boolean {
        return this.#leaping;
    }

    // By the hand or a blast, until he touches the ground.
    get isThrown(): boolean {
        return this.#thrown;
    }

    leap(): void {
        this.#leaping = true;
    }

    // By something other than his legs.
    thrown(): void {
        this.#thrown = true;
        this.#leaping = false;
    }

    // He tumbles no more, on his feet or not.
    right(): void {
        this.#tumbling = false;
    }

    // One more step in the air, at that speed. `spring` is his size's (`MonkeyBody`).
    fly(
        { speed, velocity }: { speed: number; velocity: Point },
        spring: number,
    ): void {
        this.#standing = 0;
        this.#tumbling ||= !this.#leaping && speed >= TUMBLE_SPEED * spring;
        this.#steps++;
        this.#fall = Math.max(this.#fall, velocity.y);
    }

    // One more step on something, or `held`: `inHand`, or else by an edge. The landing, if he just touched down
    // from a fall.
    land(held: boolean, inHand = false): Landing | undefined {
        const landed = !held && this.isLong ? { speed: this.#fall } : undefined;
        this.#steps = 0;
        this.#fall = 0;
        this.#leaping = false;
        this.#thrown = inHand;
        this.#standing++;
        this.#tumbling &&= !held && this.#standing < SETTLE_STEPS;
        return landed;
    }
}
