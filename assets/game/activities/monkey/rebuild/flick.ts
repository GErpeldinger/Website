import type { Act, Step } from '../../../brain/behaviour';
import type { MonkeyRequest } from '../../../ports/monkey';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import type { Outcome } from '../../../ports/motor';
import { hold } from './hold';
import repertoire from './repertoire.json';

const { windup, watch } = repertoire.flick;

// The forgotten letter: he picks it up, turns his back to its home and flicks it over his shoulder,
// then stays so until it has landed.
export function* flick(
    act: Act,
    { id, homeX }: LoosePiece,
): Generator<Step<MonkeyRequest>, Outcome, Outcome> {
    if ((yield { type: 'carry', piece: id, pace: 'run' }) === 'failed') {
        return 'failed';
    }
    const { monkeyX = 0, reducedMotion } = act.context();
    yield { type: 'face', direction: homeX < monkeyX ? 'right' : 'left' };
    yield { type: 'pose', pose: 'flick', ms: windup };
    const outcome = yield {
        type: 'send',
        pieces: [id],
        path: reducedMotion === false ? 'disc' : 'straight',
        gap: 0,
    };
    yield* hold(act, 'flick', watch, ({ flyingPieces = [] }) =>
        flyingPieces.includes(id),
    );
    return outcome;
}
