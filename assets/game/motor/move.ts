import type { MonkeyBody } from '../physics/monkey_body';
import type { PhysicsWorld } from '../physics/world';
import type { Accordion } from '../ports/accordion';
import type { Outcome } from '../ports/motor';
import type { Stance } from './appearance';
import type { Hands } from './hands';
import type { Outing } from './outing';

// What a move works with. The world and the body are asked each time: they are built again when the
// page is measured again.
export interface MoveContext {
    readonly world: () => PhysicsWorld;
    readonly body: () => MonkeyBody;
    // The time the frame in progress adds.
    readonly elapsed: () => number;
    readonly hands: Hands;
    readonly stance: Stance;
    readonly outing: Outing;
    // The row of cards he is lent.
    readonly accordion: () => Accordion | undefined;
    // How many pieces may be on their way home at once.
    readonly mostFlying: number;
}

// An outcome with something left to do once the request is answered: it emits an event, on which a
// listener may ask for the next move, which would cut this one before its answer.
export interface Answer {
    outcome: Outcome;
    after: () => void;
}

export type Ending = Outcome | Answer;

// Polled each frame until it returns how it ended. Cut short, it is simply not polled any more, and
// `cut` undoes what it had started.
export interface SteppedMove {
    steps: Generator<void, Ending>;
    cut?: () => void;
}

// Lasts `ms`, on the game's clock, then is reverted; cut short, it is reverted too.
export interface TimedMove {
    ms: number;
    revert: () => void;
}

// How a request is carried out. One that is over at once is just its ending.
export type Move = Ending | SteppedMove | TimedMove;
