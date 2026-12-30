import {
    wait,
    type Act,
    type Context,
    type Run,
} from '../../../brain/behaviour';
import type { MonkeyRequest } from '../../../ports/monkey';
import { landed } from '../super/landed';
import { Ascent, isFedUp, isGone } from './fed_up';

const LIGHT = { type: 'pose', pose: 'light', ms: 1900 } as const;
const WAIT = 100;

// What he does with the cigarette: he finds it on the floor, snatches it from the visitor's hand
// (the world lets it go; `cig.snatched` makes him say so) or gives up on it.
export type Taking = 'found' | 'snatched' | 'gave up';

// He lights the one in his mouth with the lighter. Cut short in a step, he asks for it again.
function* strike(): Run<MonkeyRequest> {
    yield LIGHT;
    yield { type: 'relight' };
}

// The page measured again on the way has lit it already.
const isLit = ({ hasCigarette }: Context): boolean => hasCigarette === true;

function* raiseLighter(act: Act): Run<MonkeyRequest> {
    if (!isLit(act.context())) {
        yield LIGHT;
    }
}

// Up there for a smoke in peace (`retreat`), unless it is taken from him while something else has the body. Work
// may bring him down as he lights it: he goes up again first.
function* smokeUpThere(act: Act): Run<MonkeyRequest> {
    const ascent = new Ascent();
    const goUp = (): Run<MonkeyRequest> => ascent.goUp(act);
    do {
        for (const part of [goUp, settle, raiseLighter]) {
            yield* part(act);
            if (isGone(act.context())) {
                return;
            }
        }
    } while (!isLit(act.context()) && ascent.isDue(act.context()));
    if (!isLit(act.context())) {
        yield { type: 'relight' };
    }
    if (!isGone(act.context())) {
        act.emit('retreat.reached', undefined);
    }
}

// He caught it in a leap: he comes down first. Floating, he never would.
const isInTheAir = ({ grounded, hanging, zeroGravity }: Context): boolean =>
    grounded === false && hanging !== true && zeroGravity !== true;

const isSettled = ({ hanging, onFloor, seats = [] }: Context): boolean =>
    hanging !== true && (onFloor !== false || seats.length > 0);

// By his hands, or on his feet where he covers a text, he goes to a place where he can stay, or down. In the
// visitor's hand, he sees to it once he is put down.
function* settle(act: Act): Run<MonkeyRequest> {
    for (;;) {
        if (isInTheAir(act.context())) {
            yield wait(WAIT);
            continue;
        }
        if (isSettled(act.context())) {
            return;
        }
        const went = yield { type: 'go', to: { rest: 'near' } };
        const { free, monkeyX = 0 } = act.context();
        if (went === 'done') {
            return;
        }
        if (free !== false) {
            yield { type: 'go', to: { x: monkeyX }, pace: 'walk', wary: true };
        }
        // The visitor may take him on his way down.
        if (act.context().free !== false) {
            return;
        }
        yield wait(WAIT);
    }
}

// `isRobbed`: it was taken right from him, so he never looked for it.
export function* takeAndLight(
    act: Act,
    taking: Taking,
    isRobbed = false,
): Run<MonkeyRequest> {
    const taken = yield { type: taking === 'gave up' ? 'discard' : 'pickup' };
    if (taken === 'failed') {
        return;
    }
    // Snatched from the hand, `cig_theft` says so.
    const leaves = taking !== 'gave up' && isFedUp(act.context());
    if (taking === 'found') {
        const usual = isRobbed ? 'snatched' : 'found';
        act.say(leaves ? 'fedUp' : usual, undefined, { force: true });
    }
    if (leaves) {
        yield* smokeUpThere(act);
        return;
    }
    yield* settle(act);
    if (taking === 'gave up') {
        act.say('giveUp');
    }
    yield* strike();
}

// The cigarette is no longer on the page. Given back lit (measured again), there is nothing left to
// do; taken by super-monkey, whose turn it interrupted, it waits for the lighter. What was said as he took it
// tells where.
export function* lightWhatCameBack(act: Act): Run<MonkeyRequest> {
    if (act.context().hasCigarette !== false) {
        return;
    }
    yield* landed(act);
    yield* act.context().saidHeLeaves === true ? smokeUpThere(act) : strike();
}
