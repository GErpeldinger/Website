import { wait, type Act, type Run } from '../../../brain/behaviour';
import type { MonkeyRequest } from '../../../ports/monkey';
import { hasMoved, isUnder, type Sight } from './sight';

// He looks up at it before he goes, in ms.
const LOOK_MS = 350;
// With no way there, he looks up at it and grumbles this often, for so long.
const GRUMBLE_EVERY = 3500;
const GRUMBLE_MS = 900;
const WAIT = 100;
// Up on a piece, he gets down once he has failed to go so many times in a row: he goes from the road instead.
const FAILURES = 3;

// What he does about a cigarette that lies up on the page, over one search.
export class UpThere {
    #looked = false;
    #grumbledAt = -Infinity;
    #wentAt: number | undefined;
    #failures = 0;

    // Not with a piece in his hands: he throws that home first.
    isDue(act: Act, { up }: Sight): boolean {
        return up && !act.context().carrying?.length;
    }

    // Goes and gets it, or, with no way there, stands under it and says so.
    *seeTo(act: Act, seen: Sight): Run<MonkeyRequest> {
        // Where it will lie, he can't tell yet.
        if (!seen.still) {
            this.#looked = false;
            yield wait(WAIT);
        } else if (seen.outOfReach) {
            yield* this.#grumble(act, seen);
        } else {
            if (!this.#looked && seen.onFloor) {
                this.#looked = true;
                yield { type: 'pose', pose: 'gaze', ms: LOOK_MS };
            }
            const went = yield { type: 'go', to: 'cigarette', pace: 'run' };
            // He got nowhere: he thinks again.
            const { now } = act.context();
            this.#failures =
                went === 'failed' && seen.onPiece ? this.#failures + 1 : 0;
            if (this.#failures >= FAILURES) {
                this.#failures = 0;
                yield { type: 'go', to: { x: seen.monkeyX } };
            } else if (went === 'failed' || now === this.#wentAt) {
                yield wait(WAIT);
            }
            this.#wentAt = now;
        }
    }

    *#grumble(act: Act, seen: Sight): Run<MonkeyRequest> {
        if (seen.onFloor && !isUnder(seen)) {
            yield { type: 'go', to: { x: seen.x }, wary: true };
            if (hasMoved(seen, act.context())) {
                return;
            }
        }
        // Under it, or stopped by a fallen piece at once: walking on would ask again and again in the same frame.
        if (seen.now - this.#grumbledAt >= GRUMBLE_EVERY) {
            this.#grumbledAt = seen.now;
            act.say('upThere', undefined, { force: true });
            yield { type: 'pose', pose: 'gaze', ms: GRUMBLE_MS };
        } else {
            yield wait(WAIT);
        }
    }
}
