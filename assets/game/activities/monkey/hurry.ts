import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { ASK_LINES } from './rebuild/ask';
import { HAUL_LINES } from './rebuild/haul';
import { NUMBER_LINES } from './rebuild/numbers';
import { open, STYLES } from './rebuild/opening';
import { programmeFor } from './rebuild/programme';
import { show } from './rebuild/show';
import { isLazy } from './rebuild/state';

// Rebuild pressed while he dawdles: he takes the work over, at a run, and goes on after a bomb.
// It is the rebuild's variant for that moment: it interrupts the lazy one, whose state only
// `canStart` can still read.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'activity',
    priority: 62,
    triggers: ['rebuild.requested'],
    resumes: 'choosing',
    canStart: isLazy,
    lines: [
        'hurry',
        'done',
        'oneMissing',
        ...ASK_LINES,
        ...NUMBER_LINES,
        ...Object.values(STYLES).map(({ line }) => line),
        ...HAUL_LINES,
    ],
    *run(_context, act) {
        const programme = programmeFor(act.context());
        open(act, programme, 'hurry');
        yield* show(act, programme, () => undefined);
    },
});
