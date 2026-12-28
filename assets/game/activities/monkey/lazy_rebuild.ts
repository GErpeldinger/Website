import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { ASK_LINES } from './rebuild/ask';
import { hasWork } from './rebuild/state';
import { tidy } from './rebuild/tidy';

// He rests (and grumbles) after every second piece, for as long as the prototype's pauses
// lasted on average.
const REST_EVERY = 2;
const REST_MS = 2200;

// Left alone with broken pieces, he tidies up by himself, slowly. Weaker than a pressed Rebuild,
// which makes him hurry, and than the visitor touching a piece, which stops him.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'activity',
    priority: 40,
    triggers: ['visitor.idle'],
    // Asked again when its turn comes, after a hurried rebuild and its finale, say: the visitor may be
    // back since, and what he broke is his to have rebuilt.
    canStart: (context) =>
        context.visitorIdle === true &&
        hasWork(context) &&
        context.reducedMotion !== true,
    lines: [
        'lazyBack',
        'lazy',
        'lazyDone',
        'crooked',
        'oneMissing',
        ...ASK_LINES,
    ],
    *run(_context, act) {
        act.say('lazyBack', undefined, { force: true });
        yield* tidy(act, {
            pace: 'walk',
            done: 'lazyDone',
            pause: (placed) =>
                placed % REST_EVERY === 0
                    ? { line: 'lazy', ms: REST_MS }
                    : undefined,
        });
    },
});
