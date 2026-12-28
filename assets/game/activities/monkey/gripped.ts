import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';

const SCARED_MS = 3000;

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
        yield { type: 'mood', mood: 'scared', ms: SCARED_MS };
    },
});
