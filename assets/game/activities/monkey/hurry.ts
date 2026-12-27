import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { HAUL_LINES } from './rebuild/haul';
import { NUMBER_LINES } from './rebuild/numbers';
import { STYLES } from './rebuild/opening';
import { programmeFor } from './rebuild/programme';
import { show } from './rebuild/show';
import { isLazy } from './rebuild/state';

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
    lines: [
        'hurry',
        'done',
        'oneMissing',
        ...NUMBER_LINES,
        ...Object.values(STYLES).map(({ line }) => line),
        ...HAUL_LINES,
    ],
    *run(_context, act) {
        act.say('hurry', undefined, { force: true });
        yield* show(act, programmeFor(act.context()), () => undefined);
    },
});
