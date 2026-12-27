import type { Outcome } from '../ports/motor';
import type { MotorRequest } from '../ports/motor';
import type { Step } from './behaviour';

// Thrown into the generator of an activity that resumes by choosing again, where it was cut.
export class CutShort extends Error {
    override readonly name = 'CutShort';

    constructor() {
        super('It was cut short.');
    }
}

// Plays one number of such an activity, and gives back what it returns, or undefined once it was cut
// short: the loop is told, and chooses again. The number needs nothing for it: it is left where it
// was, and a `finally` of its own still runs.
export function* unlessCut<Request extends MotorRequest, Result>(
    number: Generator<Step<Request>, Result, Outcome>,
): Generator<Step<Request>, Result | undefined, Outcome> {
    try {
        return yield* number;
    } catch (error) {
        if (error instanceof CutShort) {
            return undefined;
        }
        throw error;
    }
}

// Plays the turns of such an activity until one says it was the last. One that was cut short is not
// played again: the next looks at the world as it is now.
export function* untilOver<Request extends MotorRequest>(
    turn: () => Generator<Step<Request>, boolean, Outcome>,
): Generator<Step<Request>, void, Outcome> {
    let over: boolean | undefined;
    do {
        over = yield* unlessCut(turn());
    } while (over !== true);
}
