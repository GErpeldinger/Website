import type { Act, Run } from '../../../brain/behaviour';
import type { MonkeyRequest } from '../../../ports/monkey';
import { jumpFor } from './jump';
import { isUnder, type Sight } from './sight';

const HIGH = 6;
const JUMP_RANGE = 90;
const JUMP_EVERY = 700;
// Under one that lies up there, he looks up at it and grumbles before one jump in so many.
const LOOKS_UP_EVERY = 3;
const LOOK_UP_MS = 900;
// Off the floor, in the visitor's hand or on a piece, he takes it once it is this close to his head.
export const SNATCH = 30;

// His jumps at a cigarette over his head, over one search.
export class Leaps {
    #lastAt = -Infinity;
    // How many jumps are left before he looks up again.
    #blind = 0;

    isDue({ above, dx, now, onFloor, upThere }: Sight): boolean {
        const isNear = upThere ? isUnder({ dx }) : Math.abs(dx) < JUMP_RANGE;
        return (
            above > HIGH &&
            onFloor &&
            isNear &&
            now - this.#lastAt >= JUMP_EVERY
        );
    }

    // It can be taken in the air as well as on the ground. At one up there he jumps straight up: any way
    // across, he would land far from it, or off the page.
    *leap(act: Act, { above, dx, now, upThere }: Sight): Run<MonkeyRequest> {
        if (!upThere) {
            act.say('jump');
        } else {
            if (this.#blind === 0) {
                act.say('upThere', undefined, { force: true });
                yield { type: 'pose', pose: 'gaze', ms: LOOK_UP_MS };
                this.#blind = LOOKS_UP_EVERY;
            }
            this.#blind -= 1;
        }
        this.#lastAt = now;
        yield {
            type: 'jump',
            ...jumpFor(above, upThere ? 0 : dx),
            reach: SNATCH,
        };
    }
}
