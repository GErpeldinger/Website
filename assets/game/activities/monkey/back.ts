import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';

// How far he walks in from the edge he came back by, in his own px.
const WALK_IN = 90;

// He was out of the page for a while: he says where he has been and is put back. An activity,
// since it asks the body; above the flee (80), as a bomb is no reason to run from where he is
// not. What he was doing (the rebuild resumes) goes on afterwards.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'activity',
    priority: 90,
    triggers: ['monkey.left'],
    // Blown out again as he walks in, that walk has no floor to end on.
    restarts: true,
    canStart: ({ trigger }) => trigger?.name === 'monkey.left',
    lines: ['backTop', 'backSide'],
    *run({ trigger }, act) {
        if (trigger?.name !== 'monkey.left') {
            return;
        }
        const { side } = trigger.payload;
        act.say(side === 'top' ? 'backTop' : 'backSide', undefined, {
            force: true,
        });
        yield { type: 'enter', from: side };
        if (side === 'top') {
            return;
        }
        // The context read now, not the one the behaviour started with: he was elsewhere then.
        const { monkeyX, monkeyScale = 1 } = act.context();
        if (monkeyX !== undefined) {
            const way = (side === 'left' ? 1 : -1) * WALK_IN * monkeyScale;
            yield {
                type: 'go',
                to: { x: monkeyX + way },
                // A fallen piece as wide as the page would push him out again, for ever.
                through: true,
                // The visitor may take him on the way, and put him down by his cigarette.
                wary: true,
            };
        }
    },
});
