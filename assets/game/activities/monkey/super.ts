import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { isRebuilding } from './rebuild/state';
import { isFedUp } from './search/fed_up';
import { superAllowed } from './super/allowed';
import { landed } from './super/landed';

// The art's transformation takes 2 s, the last 0.4 of them fists on his hips.
const TRANSFORM_MS = 1600;

// His cigarette is where no jump reaches, in the visitor's hand or up on the page: he flies at it. Above
// the search (60), which goes on afterwards and lights it, and below the flee (80), which ends the form
// for good: it does not resume, and `cig.withheld` comes again if it is still up there.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'activity',
    priority: 65,
    triggers: ['cig.withheld'],
    // Asked again when it had to wait for a flee: the cigarette may be within reach by then. One that only
    // lies up there can wait for the end of a rebuild; the visitor who holds it is teasing him.
    canStart: (context) =>
        context.cigaretteOutOfReach === true &&
        superAllowed(context) &&
        (context.cigaretteHeld === true || !isRebuilding(context)),
    lines: ['super', 'found', 'fedUp'],
    *run(_context, act) {
        yield* landed(act);
        // A carry cut short may have left a piece overhead, which would fly with him.
        yield { type: 'drop' };
        act.say('super', undefined, { force: true });
        yield { type: 'pose', pose: 'transform', ms: TRANSFORM_MS };
        if ((yield { type: 'fly' }) === 'failed') {
            return;
        }
        // Snatched from the hand, `cig.snatched` has him say so; let go before that, he found it.
        const held = act.context().cigaretteHeld;
        yield { type: 'pickup' };
        if (held !== true) {
            const line = isFedUp(act.context()) ? 'fedUp' : 'found';
            act.say(line, undefined, { force: true });
        }
    },
});
