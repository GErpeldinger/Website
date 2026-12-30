import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { mayClimb } from './rest/idle';
import { comeDown } from './rest/seat';

// A visitor who only looks sees it once, then no more than every 4 minutes.
const QUIET_MS = 30_000;
const COOLDOWN_MS = 240_000;
// His tune twice (assets/cards/tune.ts), and a last push.
const TUNES_MS = 8060;
// Three times in ten he has a word about it, and stays for as long as it takes.
const SAYS = 0.3;
const WORD_MS = 2500;

// Now and then he climbs onto the row of cards and plays it, then comes down. It fills idle time, before a smoke
// on his feet (0).
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'ambient',
    priority: 1,
    triggers: [],
    cooldown: COOLDOWN_MS,
    lines: ['played'],
    canStart: (context) =>
        mayClimb(context, QUIET_MS) && context.playsAt?.() !== undefined,
    *run(_context, act) {
        const stand = act.context().playsAt?.();
        if (!stand || (yield { type: 'go', to: { stand } }) !== 'done') {
            return;
        }
        const played = yield { type: 'play', ms: TUNES_MS };
        const { roll = 1 } = act.context();
        if (played === 'done' && roll < SAYS && act.say('played')) {
            yield { type: 'pose', pose: 'perch', ms: WORD_MS };
        }
        yield* comeDown(act);
    },
});
