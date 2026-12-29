import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';

// He is scared for as long as he hangs, and no longer than this many looks.
const LOOK_MS = 300;
const LOOKS = 10;

// The visitor drags him past an edge, and he holds on to it. By himself, he knows what he is doing.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'reflex',
    priority: 10,
    triggers: ['monkey.gripped'],
    canStart: ({ trigger }) =>
        trigger?.name === 'monkey.gripped' && trigger.payload.by === 'drag',
    lines: ['gripped'],
    *run(_context, act) {
        act.say('gripped');
        for (let look = 0; look < LOOKS; look++) {
            if (look > 0 && act.context().perched === true) {
                return;
            }
            yield { type: 'mood', mood: 'scared', ms: LOOK_MS };
        }
    },
});
