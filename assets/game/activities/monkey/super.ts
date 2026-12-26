import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { superAllowed } from './super/allowed';
import { landed } from './super/landed';

// The art's transformation takes 2 s, the last 0.4 of them fists on his hips.
const TRANSFORM_MS = 1600;

// The visitor keeps his cigarette where no jump reaches: he stops jumping and flies at it. Above
// the search (60), which goes on afterwards and lights it, and below the flee (80), which ends the
// form for good: it does not resume, and `cig.withheld` comes again if he is still robbed.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'activity',
    priority: 65,
    triggers: ['cig.withheld'],
    // Asked again when it had to wait for a flee: the cigarette may be within reach by then.
    canStart: (context) =>
        context.cigaretteOutOfReach === true && superAllowed(context),
    lines: ['super', 'found'],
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
            act.say('found', undefined, { force: true });
        }
    },
});
