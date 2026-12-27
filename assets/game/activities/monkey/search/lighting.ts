import type { Act, Run } from '../../../brain/behaviour';
import type { MonkeyRequest } from '../../../ports/monkey';
import { landed } from '../super/landed';

const LIGHT_MS = 1900;

// What he does with the cigarette: he finds it on the floor, snatches it from the visitor's hand
// (the world lets it go; `cig.snatched` makes him say so) or gives up on it.
export type Taking = 'found' | 'snatched' | 'gave up';

// He lights the one in his mouth with the lighter. Cut short in a step, he asks for it again.
function* strike(): Run<MonkeyRequest> {
    yield { type: 'pose', pose: 'light', ms: LIGHT_MS };
    yield { type: 'relight' };
}

export function* takeAndLight(act: Act, taking: Taking): Run<MonkeyRequest> {
    const taken = yield { type: taking === 'gave up' ? 'discard' : 'pickup' };
    if (taken === 'failed') {
        return;
    }
    if (taking === 'gave up') {
        act.say('giveUp');
    } else if (taking === 'found') {
        act.say('found', undefined, { force: true });
    }
    yield* strike();
}

// The cigarette is no longer on the page. Given back lit (measured again), there is nothing left to
// do; taken by super-monkey, whose turn it interrupted, it waits for the lighter.
export function* lightWhatCameBack(act: Act): Run<MonkeyRequest> {
    if (act.context().hasCigarette !== false) {
        return;
    }
    yield* landed(act);
    yield* strike();
}
