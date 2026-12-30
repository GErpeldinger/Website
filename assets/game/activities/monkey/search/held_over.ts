import { wait, type Act, type Run } from '../../../brain/behaviour';
import type { MonkeyRequest } from '../../../ports/monkey';
import { isOnRoof, isUnder, type Sight } from './sight';

const WAIT = 100;
// He follows it this far at a time, to read where it went again, in px. Less than this, he got nowhere.
const STEP = 40;
const MOVED = 1;
// As near to it as he gets up there, he waits this long, in ms, before he goes and jumps for it from the road.
const PATIENCE = 1000;

// The visitor holds it higher than his feet while he is up on the page: walking off after it would only take
// him farther from it.
export class HeldOver {
    #since: number | undefined;

    // On a fallen piece or in the middle of a hop, he goes after it as from the road.
    isDue(act: Act, { held, below }: Sight): boolean {
        const context = act.context();
        return (
            held &&
            !below &&
            context.zeroGravity !== true &&
            (isOnRoof(context) || context.upOnPage?.() === true)
        );
    }

    // Along what he stands on, to its end. Then he gets down for one he can jump at from the road.
    *follow(act: Act, seen: Sight): Run<MonkeyRequest> {
        const { dx, monkeyX, now, outOfReach } = seen;
        if (!isUnder(seen) && !isOnRoof(act.context())) {
            const step = Math.max(-STEP, Math.min(STEP, dx));
            yield {
                type: 'go',
                to: { x: monkeyX + step },
                pace: 'chase',
                wary: true,
                stays: true,
            };
            const { monkeyX: x = monkeyX } = act.context();
            if (Math.abs(x - monkeyX) >= MOVED) {
                this.#since = undefined;
                return;
            }
        }
        this.#since ??= now;
        if (outOfReach || now - this.#since < PATIENCE) {
            yield wait(WAIT);
        } else {
            yield { type: 'go', to: { x: monkeyX } };
        }
    }
}
