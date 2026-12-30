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
import { HeldOver } from './search/held_over';
import { Leaps, SNATCH } from './search/leaps';
import {
    lightWhatCameBack,
    takeAndLight,
    type Taking,
} from './search/lighting';
import { goTheWrongWay, notice } from './search/notice';
import {
    isOnRoof,
    isUnder,
    searchedFor,
    sight,
    type Sight,
} from './search/sight';
import { UpThere } from './search/up_there';
import { Way } from './search/way';

// The prototype's timings and distances. Times are in ms of game time, distances in his own px.
// Under a cigarette he cannot reach yet, he looks again this often.
const WAIT_UNDER = 100;
const GIVE_UP_AFTER = 12_000;
// Sooner when there is no way up to it, and no super-monkey to come.
const GIVE_UP_THERE = 4500;
// A move that brings him less than this nearer, in px of the page, brings him nowhere.
const NEARER = 1;
// He walks after the visitor's hand this far at a time, to read where it went again.
const CHASE_STEP = 40;
// Taken right from him, it is within his reach: he stands there this long before he goes for it.
const STUNNED = 900;

// He is up on the page, and it lies there too.
const isUpWithHim = (seen: Sight): boolean =>
    seen.onPiece && !seen.held && !seen.below;

// ... or he is about to land there, just let go of, and the visitor has not taken it.
const isOffFloor = (act: Act, { held, onFloor }: Sight): boolean =>
    !onFloor && !held && act.context().zeroGravity !== true;

// A step the wrong way would take him down.
const staysUp = (act: Act, seen: Sight): boolean =>
    isOffFloor(act, seen) && !seen.below;

// By his hands with nothing to take from there, he will drop. From up there, he sees where it falls or rolls to
// before he goes: maybe onto another piece.
const isWaiting = (act: Act, seen: Sight): boolean =>
    act.context().hanging === true || (isOffFloor(act, seen) && !seen.still);

// Lying at his feet, or no higher than his arm on a piece, beside him or under him.
const isAtHand = (seen: Sight): boolean =>
    isUpWithHim(seen) || (seen.onFloor && !seen.held && seen.raised)
        ? seen.above <= SNATCH && Math.abs(seen.dx) <= ARM
        : seen.onFloor && !seen.held && isUnder(seen);

// In the picture, he is behind the page: he takes nothing from there.
const canTake = (seen: Sight): boolean =>
    !seen.away &&
    (isAtHand(seen) ||
        withinReach(
            seen.cigarette,
            { x: seen.monkeyX, y: seen.monkeyTop },
            SNATCH * seen.scale,
        ));

// Out of his reach for 12 s, or held there: it is gone. The time spent suspended does not count.
const isHopeless = (seen: Sight, since: Sight): boolean =>
    !seen.withheld &&
    seen.searched - since.searched >=
        (seen.up && seen.still && seen.outOfReach
            ? GIVE_UP_THERE
            : GIVE_UP_AFTER);

// How far it is from the top of his head.
const farFrom = ({ cigarette, monkeyX, monkeyTop }: Sight): number =>
    Math.hypot(cigarette.x - monkeyX, cigarette.y - monkeyTop);

// His last move brought him nearer to one that lies than he had come, `nearest`: he is on a way that leads to
// it, and it may only have rolled a little. As he can't come nearer for ever, it ends.
const isGettingThere = (seen: Sight, nearest: number): boolean =>
    !seen.held && !seen.outOfReach && farFrom(seen) <= nearest - NEARER;

const isLostUpThere = ({ up, outOfReach }: Sight): boolean => up && outOfReach;

// It went from hand to hand, or in or out of his reach, or up on the page, or his way there came or went. Or he
// is out of the picture, where the way down from a roof is long.
const hasChanged = (seen: Sight, since: Sight): boolean =>
    seen.held !== since.held ||
    seen.withheld !== since.withheld ||
    seen.up !== since.up ||
    seen.away !== since.away ||
    isLostUpThere(seen) !== isLostUpThere(since);

const takingOf = (
    seen: Sight,
    since: Sight,
    nearest: number,
): Taking | undefined => {
    if (canTake(seen)) {
        return seen.held ? 'snatched' : 'found';
    }
    return isHopeless(seen, since) && !isGettingThere(seen, nearest)
        ? 'gave up'
        : undefined;
};

// Floating up to it, a walk would stop him in the air.
const waitsUnder = (act: Act, seen: Sight): boolean =>
    isUnder(seen) && (seen.onFloor || act.context().zeroGravity === true);

// By a fallen piece on his way to one that lies.
const isHeldUp = (act: Act, { held }: Sight, way: Way): boolean =>
    !held && way.isBlocked(act.context());

const walkTo = (
    { held, monkeyX, onFloor, raised, scale, still, x, dx }: Sight,
    through: boolean,
): MonkeyRequest => ({
    type: 'go',
    // Just let go of up there, it has yet to land: he may have to climb.
    ...(held || (raised && onFloor && !still)
        ? {
              to: {
                  x:
                      monkeyX +
                      Math.max(-CHASE_STEP, Math.min(CHASE_STEP, dx)) * scale,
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

// He goes to it, jumps at it or waits under it until he has it, or gives up on it, and lights it. The 12 s are
// counted from `first`, and again from each time it changes hands or goes in or out of his reach. Over, they let
// him finish the way he is on.
function* goAfterIt(
    act: Act,
    first: Sight,
    isRobbed: boolean,
): Run<MonkeyRequest> {
    let since = first;
    let nearest = Infinity;
    // Held up by fallen pieces he can't throw out of his way, he squeezes past them from then on.
    let squeeze = false;
    const leaps = new Leaps();
    const upThere = new UpThere();
    let heldOver = new HeldOver();
    const way = new Way();
    for (let seen = yield* find(act); seen; seen = yield* find(act)) {
        if (hasChanged(seen, since)) {
            since = seen;
            nearest = Infinity;
            heldOver = new HeldOver();
            // Lying again, it is worth another throw.
            squeeze &&= seen.held;
        }
        const taking = takingOf(seen, since, nearest);
        nearest = Math.min(nearest, farFrom(seen));
        if (taking) {
            yield* takeAndLight(act, taking, isRobbed);
            yield wait(WAIT_UNDER);
            return;
        } else if (upThere.isDue(act, seen)) {
            yield* upThere.seeTo(act, seen);
        } else if (isWaiting(act, seen)) {
            yield wait(WAIT_UNDER);
        } else if (heldOver.isDue(act, seen)) {
            yield* heldOver.follow(act, seen);
        } else if (leaps.isDue(seen)) {
            yield* leaps.leap(act, seen);
        } else if (waitsUnder(act, seen)) {
            yield wait(WAIT_UNDER);
        } else if (!squeeze && isHeldUp(act, seen, way)) {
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
        'snatched',
        'fedUp',
        'giveUp',
        'inTheWay',
        'missed',
    ],
    *run({ trigger }, act) {
        // Knocked over, he gets on his feet first. From a roof, that would bring him back to the road.
        if (!isOnRoof(act.context())) {
            yield { type: 'stand' };
        }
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
            // Lit, it is gone from the page. Lost again meanwhile, he starts afresh.
            for (
                let seen: Sight | undefined = first;
                seen;
                seen = yield* find(act)
            ) {
                yield* goAfterIt(act, seen, isTaken);
            }
        }
    },
});
