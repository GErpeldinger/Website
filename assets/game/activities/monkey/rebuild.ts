import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { ASK_LINES } from './rebuild/ask';
import { HAUL_LINES } from './rebuild/haul';
import { NUMBER_LINES } from './rebuild/numbers';
import { OPENING_LINES, openingLine } from './rebuild/opening';
import { programmeFor } from './rebuild/programme';
import { show } from './rebuild/show';
import { hasWork, isHurrying, isLazy } from './rebuild/state';

// The prototype said a word about the work on the third piece, then on every seventh after it.
const SAYS_BUILD_EVERY = 7;
const SAYS_BUILD_AT = 3;

// Just above the search for his cigarette (60), which waits: a button pressed must be seen to work.
// Weaker than fleeing a bomb, which it resumes after.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'activity',
    priority: 62,
    triggers: ['rebuild.requested'],
    resumes: 'choosing',
    // `monkey/hurry` takes the request when he is already tidying, slowly. With nothing to bring home
    // it would only say `back` and `done`.
    canStart: (context) =>
        hasWork(context) && !isLazy(context) && !isHurrying(context),
    lines: [
        ...OPENING_LINES,
        ...NUMBER_LINES,
        'build',
        'done',
        'oneMissing',
        ...ASK_LINES,
        ...HAUL_LINES,
    ],
    // The live context: this rebuild is counted in it.
    *run(_context, act) {
        const context = act.context();
        const programme = programmeFor(context);
        act.say(openingLine(context, programme), undefined, { force: true });
        yield* show(act, programme, (placed) =>
            placed % SAYS_BUILD_EVERY === SAYS_BUILD_AT
                ? { line: 'build' }
                : undefined,
        );
    },
});
