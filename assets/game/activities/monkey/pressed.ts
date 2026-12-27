import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { canRush, isAskedFor, piecesOut, SUPER } from './rebuild/state';

// Rebuild pressed again when he cannot go any faster: he rushes already, motion is reduced, or
// all that is left is in the air or in the visitor's hand. As super-monkey he has his cigarette to
// fetch first, and the rebuild comes after.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'line',
    priority: 0,
    triggers: ['rebuild.requested'],
    cooldown: 2000,
    canStart: (context) =>
        (isAskedFor(context) && !canRush(context)) ||
        (context.running?.includes(SUPER) === true && piecesOut(context) > 0),
    lines: ['rushing'],
    // eslint-disable-next-line require-yield -- a line has nothing to wait for
    *run(_context, act) {
        act.say('rushing', undefined, { force: true });
    },
});
