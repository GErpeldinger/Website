import { defineBehaviour, type Act } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { ASK_LINES } from './rebuild/ask';
import { hasWork } from './rebuild/state';
import { tidy } from './rebuild/tidy';
import { canSit } from './sit/allowed';

// He rests (and grumbles) after every second piece, for as long as the prototype's pauses
// lasted on average.
const REST_EVERY = 2;
const REST_MS = 2200;
// How often he goes and sits down once he is done, when he can.
const SIT_CHANCE = 0.5;

// Either he says that he is done, or `monkey/sit` says that he is going to sit down, and he does.
const rest = (act: Act): void => {
    const context = act.context();
    if (canSit(context) && (context.roll ?? 1) < SIT_CHANCE) {
        act.emit('chores.finished', undefined);
    } else {
        act.say('lazyDone', undefined, { force: true });
    }
};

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
            done: rest,
            pause: (placed) =>
                placed % REST_EVERY === 0
                    ? { line: 'lazy', ms: REST_MS }
                    : undefined,
        });
    },
});
