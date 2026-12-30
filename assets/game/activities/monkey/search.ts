import {
    defineBehaviour,
    wait,
    type Act,
    type Run,
    type Step,
} from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { ARM, withinReach } from '../../ports/monkey_cigarette';
import type { Outcome } from '../../ports/motor';
import { Leaps, SNATCH } from './search/leaps';
import {
    lightWhatCameBack,
    takeAndLight,
    type Taking,
} from './search/lighting';
import { goTheWrongWay, notice } from './search/notice';
import { isUnder, searchedFor, sight, type Sight } from './search/sight';
import { UpThere } from './search/up_there';
import { Way } from './search/way';

// The prototype's timings and distances. Times are in ms of game time, distances in px.
// Under a cigarette he cannot reach yet, he looks again this often.
const WAIT_UNDER = 100;
const GIVE_UP_AFTER = 12_000;
// Sooner when there is no way up to it, and no super-monkey to come.
const GIVE_UP_THERE = 4500;
// He walks after the visitor's hand this far at a time, to read where it went again.
const CHASE_STEP = 40;
// Taken right from him, it is within his reach: he stands there this long before he goes for it.
const STUNNED = 900;

// He is up on the page, and it lies there too.
const isUpWithHim = (seen: Sight): boolean =>
    seen.onPiece && !seen.held && !seen.below;

// ... or he is about to land there, just let go of: a step the wrong way would take him down.
const staysUp = (act: Act, seen: Sight): boolean =>
    !seen.onFloor &&
    !seen.held &&
    !seen.below &&
    act.context().zeroGravity !== true;

// Lying at his feet, or no higher than his arm on a piece, beside him or under him.
const isAtHand = (seen: Sight): boolean =>
    isUpWithHim(seen) || (seen.onFloor && !seen.held && seen.raised)
        ? seen.above <= SNATCH && Math.abs(seen.dx) <= ARM
        : seen.onFloor && !seen.held && isUnder(seen);

const canTake = (seen: Sight): boolean =>
    isAtHand(seen) ||
    withinReach(seen.cigarette, { x: seen.monkeyX, y: seen.monkeyTop }, SNATCH);

// Out of his reach for 12 s, or held there: it is gone. The time spent suspended does not count.
const isHopeless = (seen: Sight, since: Sight): boolean =>
    !seen.withheld &&
    seen.searched - since.searched >=
        (seen.up && seen.still && seen.outOfReach
            ? GIVE_UP_THERE
            : GIVE_UP_AFTER);

const isLostUpThere = ({ up, outOfReach }: Sight): boolean => up && outOfReach;

// It went from hand to hand, or in or out of his reach, or up on the page, or his way there came or went.
const hasChanged = (seen: Sight, since: Sight): boolean =>
    seen.held !== since.held ||
    seen.withheld !== since.withheld ||
    seen.up !== since.up ||
    isLostUpThere(seen) !== isLostUpThere(since);

const takingOf = (seen: Sight, since: Sight): Taking | undefined => {
    if (canTake(seen)) {
        return seen.held ? 'snatched' : 'found';
    }
    return isHopeless(seen, since) ? 'gave up' : undefined;
};

// Floating up to it, a walk would stop him in the air.
const waitsUnder = (act: Act, seen: Sight): boolean =>
    isUnder(seen) && (seen.onFloor || act.context().zeroGravity === true);

const walkTo = (
    { held, monkeyX, onFloor, raised, still, x, dx }: Sight,
    through: boolean,
): MonkeyRequest => ({
    type: 'go',
    // Just let go of up there, it has yet to land: he may have to climb.
    ...(held || (raised && onFloor && !still)
        ? {
              to: {
                  x: monkeyX + Math.max(-CHASE_STEP, Math.min(CHASE_STEP, dx)),
              },
              pace: 'chase',
          }
        : { to: { x } }),
    ...(through ? { through } : {}),
    wary: true,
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
// counted from `first`, and again from each time it changes hands or goes in or out of his reach.
function* goAfterIt(act: Act, first: Sight): Run<MonkeyRequest> {
    let since = first;
    // Held up by fallen pieces he can't throw out of his way, he squeezes past them from then on.
    let squeeze = false;
    const leaps = new Leaps();
    const upThere = new UpThere();
    const way = new Way();
    for (let seen = yield* find(act); seen; seen = yield* find(act)) {
        if (hasChanged(seen, since)) {
            since = seen;
            // Lying again, it is worth another throw.
            squeeze &&= seen.held;
        }
        const taking = takingOf(seen, since);
        if (taking) {
            // Lit, it is gone from the page; lost again meanwhile, he goes after it again.
            yield* takeAndLight(act, taking);
            yield wait(WAIT_UNDER);
        } else if (upThere.isDue(act, seen)) {
            yield* upThere.seeTo(act, seen);
        } else if (act.context().hanging === true) {
            // It is not up there with him: he will drop.
            yield wait(WAIT_UNDER);
        } else if (leaps.isDue(seen)) {
            yield* leaps.leap(act, seen);
        } else if (waitsUnder(act, seen)) {
            yield wait(WAIT_UNDER);
        } else if (!seen.held && !squeeze && way.isBlocked(act.context())) {
            squeeze = !(yield* way.clear(act));
            // The 12 s are paused while he throws.
            const thrown = searchedFor(act.context()) - seen.searched;
            since = { ...since, searched: since.searched + thrown };
        } else {
            const isStuck: boolean = (yield walkTo(seen, squeeze)) === 'failed';
            if (isStuck && squeeze) {
                // Not even so: at once, he would ask again and again in the same frame.
                yield wait(WAIT_UNDER);
            }
            squeeze ||= isStuck;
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
    // Taken from him again before he has lit it.
    restarts: true,
    // It may have waited for a flee, and super-monkey got the cigarette back first: it is still
    // this behaviour that lights it.
    canStart: ({ trigger, cigarette, hasCigarette }) =>
        trigger?.name === 'cig.lost' &&
        (cigarette !== undefined || hasCigarette === false),
    lines: [
        'search',
        'jump',
        'upThere',
        'found',
        'giveUp',
        'inTheWay',
        'missed',
    ],
    *run({ trigger }, act) {
        // Knocked over, he gets on his feet first.
        yield { type: 'stand' };
        const cause =
            trigger?.name === 'cig.lost' ? trigger.payload.cause : undefined;
        const isTaken = cause === 'taken';
        if (isTaken) {
            yield wait(STUNNED);
        } else {
            yield* notice(act, cause === 'sneeze');
        }
        const first = yield* find(act);
        if (first) {
            // One that lies up there, or that was taken from him, he has seen.
            if (!isTaken && !first.up && !staysUp(act, first)) {
                yield* goTheWrongWay(act, first);
            }
            yield* goAfterIt(act, first);
        }
    },
});
