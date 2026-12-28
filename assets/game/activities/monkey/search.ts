import {
    defineBehaviour,
    wait,
    type Act,
    type Run,
    type Step,
} from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { withinReach } from '../../ports/monkey_cigarette';
import type { Outcome } from '../../ports/motor';
import { jumpFor } from './search/jump';
import {
    lightWhatCameBack,
    takeAndLight,
    type Taking,
} from './search/lighting';
import { goTheWrongWay, notice } from './search/notice';
import { searchedFor, sight, type Sight } from './search/sight';
import { Way } from './search/way';

// The prototype's timings and distances. Times are in ms of game time, distances in px.
const REACHED = 10;
const HIGH = 6;
const JUMP_RANGE = 90;
const JUMP_EVERY = 700;
// Under a cigarette he cannot reach yet, he looks again this often.
const WAIT_UNDER = 100;
const GIVE_UP_AFTER = 12_000;
// Held by the visitor, it is snatched once it comes this close to his head, and he walks after it
// this far at a time, to read where it went again.
const SNATCH = 30;
const CHASE_STEP = 40;

const isHigh = ({ above }: Sight): boolean => above > HIGH;

const isUnder = ({ dx }: Sight): boolean => Math.abs(dx) <= REACHED;

// In the visitor's hand, it only has to come within reach of his head.
const canTake = (seen: Sight): boolean =>
    seen.hold === 'none'
        ? isUnder(seen) && !isHigh(seen) && seen.onFloor
        : withinReach(
              seen.cigarette,
              { x: seen.monkeyX, y: seen.monkeyTop },
              SNATCH,
          );

// Out of his reach for 12 s, or held there: it is gone. The time spent suspended does not count.
const isHopeless = (seen: Sight, since: Sight): boolean =>
    seen.hold !== 'withheld' && seen.searched - since.searched >= GIVE_UP_AFTER;

const takingOf = (seen: Sight, since: Sight): Taking | undefined => {
    if (canTake(seen)) {
        return seen.hold === 'none' ? 'found' : 'snatched';
    }
    return isHopeless(seen, since) ? 'gave up' : undefined;
};

const canJumpAt = (seen: Sight): boolean =>
    isHigh(seen) && seen.onFloor && Math.abs(seen.dx) < JUMP_RANGE;

// Held, it can be snatched in the air as well as on the ground.
const jumpAt = ({ above, dx, hold }: Sight): MonkeyRequest => ({
    type: 'jump',
    ...jumpFor(above, dx),
    ...(hold === 'none' ? {} : { reach: SNATCH }),
});

const walkTo = (
    { hold, monkeyX, x, dx }: Sight,
    through: boolean,
): MonkeyRequest => ({
    type: 'walk',
    ...(hold === 'none'
        ? { x }
        : {
              x: monkeyX + Math.max(-CHASE_STEP, Math.min(CHASE_STEP, dx)),
              pace: 'chase',
          }),
    ...(through ? { through } : {}),
    // To one that lies, he stops at what he meets.
    ...(!through && hold === 'none' ? { wary: true } : {}),
});

// Where the cigarette is now: it rolls, and so does he. No longer on the page, he lights the one he
// has back; lost again meanwhile, he looks for that one.
function* find(
    act: Act,
): Generator<Step<MonkeyRequest>, Sight | undefined, Outcome> {
    const seen = sight(act.context());
    if (seen) {
        return seen;
    }
    yield* lightWhatCameBack(act);
    return sight(act.context());
}

// He goes to it, jumps at it or waits under it until he has it, or gives up on it. The 12 s are
// counted from `first`, and again from each time it changes hands or comes within his reach.
function* goAfterIt(act: Act, first: Sight): Run<MonkeyRequest> {
    let since = first;
    let jumpedAt = -Infinity;
    // Held up by fallen pieces he can't throw out of his way, he squeezes past them from then on.
    let squeeze = false;
    const way = new Way();
    for (let seen = yield* find(act); seen; seen = yield* find(act)) {
        if (seen.hold !== since.hold) {
            since = seen;
            // Lying again, it is worth another throw.
            squeeze &&= seen.hold !== 'none';
        }
        const taking = takingOf(seen, since);
        if (taking) {
            // Lit, it is gone from the page; lost again meanwhile, he goes after it again.
            yield* takeAndLight(act, taking);
            yield wait(WAIT_UNDER);
        } else if (canJumpAt(seen) && seen.now - jumpedAt >= JUMP_EVERY) {
            act.say('jump');
            jumpedAt = seen.now;
            yield jumpAt(seen);
        } else if (
            isUnder(seen) &&
            (seen.onFloor || act.context().zeroGravity === true)
        ) {
            // Floating up to it, a walk would stop him in the air.
            yield wait(WAIT_UNDER);
        } else if (
            seen.hold === 'none' &&
            !squeeze &&
            way.isBlocked(act.context())
        ) {
            squeeze = !(yield* way.clear(act));
            // The 12 s are paused while he throws.
            const thrown = searchedFor(act.context()) - seen.searched;
            since = { ...since, searched: since.searched + thrown };
        } else {
            squeeze = (yield walkTo(seen, squeeze)) === 'failed' || squeeze;
        }
    }
}

// Priority 60 and it resumes: why is in docs/architecture.md, Decisions.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'activity',
    priority: 60,
    triggers: ['cig.lost'],
    resumes: true,
    // It may have waited for a flee, and super-monkey got the cigarette back first: it is still
    // this behaviour that lights it.
    canStart: ({ trigger, cigarette, hasCigarette }) =>
        trigger?.name === 'cig.lost' &&
        (cigarette !== undefined || hasCigarette === false),
    lines: ['search', 'jump', 'found', 'giveUp', 'inTheWay', 'missed'],
    *run({ trigger }, act) {
        // Knocked over, he gets on his feet first.
        yield { type: 'stand' };
        yield* notice(
            act,
            trigger?.name === 'cig.lost' && trigger.payload.cause === 'sneeze',
        );
        const first = yield* find(act);
        if (first) {
            yield* goTheWrongWay(act, first);
            yield* goAfterIt(act, first);
        }
    },
});
