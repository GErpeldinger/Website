import type { Act, Run } from '../../../brain/behaviour';
import type { MonkeyRequest } from '../../../ports/monkey';
import { jumpFor } from './jump';
import type { Sight } from './sight';

// In his own px.
const HIGH = 6;
const JUMP_RANGE = 90;
const JUMP_EVERY = 700;
// Off the floor, in the visitor's hand or on a piece, he takes it once it is this close to his head.
export const SNATCH = 30;

// His jumps at a cigarette over his head, over one search: only at one a jump gets.
export class Leaps {
    #lastAt = -Infinity;

    isDue({ above, dx, now, onFloor, up, outOfReach }: Sight): boolean {
        return (
            above > HIGH &&
            onFloor &&
            !up &&
            !outOfReach &&
            Math.abs(dx) < JUMP_RANGE &&
            now - this.#lastAt >= JUMP_EVERY
        );
    }

    // It can be taken in the air as well as on the ground.
    *leap(act: Act, { above, dx, now }: Sight): Run<MonkeyRequest> {
        act.say('jump');
        this.#lastAt = now;
        yield { type: 'jump', ...jumpFor(above, dx), reach: SNATCH };
    }
}
