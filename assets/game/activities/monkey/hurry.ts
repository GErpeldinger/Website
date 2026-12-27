import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { HAUL_LINES } from './rebuild/haul';
import { isLazy } from './rebuild/state';
import { tidy } from './rebuild/tidy';

// Rebuild pressed while he dawdles: he takes the work over, at a run, and goes on after a bomb.
// It is the rebuild's variant for that moment: it interrupts the lazy one, whose state only
// `canStart` can still read.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'activity',
    priority: 50,
    triggers: ['rebuild.requested'],
    resumes: 'choosing',
    canStart: isLazy,
    lines: ['hurry', 'done', 'oneMissing', ...HAUL_LINES],
    *run(_context, act) {
        act.say('hurry', undefined, { force: true });
        yield* tidy(act, {
            pace: 'run',
            showy: true,
            done: 'done',
            pause: () => undefined,
        });
    },
});
