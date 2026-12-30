import { defineBehaviour, wait } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';

// The page is seen first, then heard: he has just appeared on it.
const LOOK_MS = 900;

// He says what the site is, once, as the visitor arrives. Anything else he has to do comes first, and
// then it is not said.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'ambient',
    priority: 10,
    triggers: ['visitor.arrived'],
    canStart: ({ trigger }) => trigger?.name === 'visitor.arrived',
    lines: ['hello'],
    *run(_context, act) {
        yield wait(LOOK_MS);
        act.say('hello');
    },
});
