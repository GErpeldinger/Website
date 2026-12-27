import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { HAUL_LINES } from './rebuild/haul';
import { rushHome } from './rebuild/rush';
import { canRush } from './rebuild/state';

// Rebuild pressed again during a hurried rebuild: he throws everything home. It interrupts the
// rebuild, which then resumes to wait for the last flights and have its ending.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'activity',
    priority: 63,
    triggers: ['rebuild.requested'],
    resumes: 'choosing',
    canStart: canRush,
    lines: ['rush', ...HAUL_LINES],
    *run(_context, act) {
        act.say('rush', undefined, { force: true });
        yield* rushHome(act);
    },
});
