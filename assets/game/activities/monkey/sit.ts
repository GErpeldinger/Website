import { defineBehaviour, wait } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { canSit, SEAT } from './sit/allowed';

// How long he stays if nothing calls him, and how often he looks whether he is still there: the loop
// sleeps in between.
const STAY_MS = 90_000;
const LOOK_MS = 500;

// He has tidied up by himself, and sits down for a smoke. Weaker than all the visitor can call him
// with, his next tidying (40) included: whatever takes the body has the Motor bring him back first.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'activity',
    priority: 30,
    triggers: ['chores.finished'],
    canStart: canSit,
    lines: ['sitDown'],
    *run(_context, act) {
        act.say('sitDown', undefined, { force: true });
        yield { type: 'visit', place: SEAT };
        // He is not there, and this is over, if he couldn't get there.
        const until = act.context().now + STAY_MS;
        while (
            act.context().inBackground === true &&
            act.context().now < until
        ) {
            yield wait(LOOK_MS);
        }
        const { inBackground, monkeyX } = act.context();
        // Back on the road, he stops in front of the seat.
        if (inBackground === true && monkeyX !== undefined) {
            yield { type: 'go', to: { x: monkeyX }, pace: 'walk' };
        }
    },
});
