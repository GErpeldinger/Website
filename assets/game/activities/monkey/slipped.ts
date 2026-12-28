import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';

// Long enough to see his fingers open.
const OPEN_MS = 200;

// The edge leaves his hands. A blast has its own looks. The line comes first: his hands show over it.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'reflex',
    priority: 10,
    triggers: ['monkey.slipped'],
    canStart: ({ trigger }) =>
        trigger?.name === 'monkey.slipped' && trigger.payload.cause !== 'blast',
    lines: ['slipped'],
    *run(_context, act) {
        act.say('slipped');
        yield { type: 'pose', pose: 'slip', ms: OPEN_MS };
    },
});
