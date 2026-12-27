import type { Act } from '../../../brain/behaviour';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import repertoire from './repertoire.json';
import type { ShowNumber, Steps } from './show_number';
import { gone } from './state';
import { sweep } from './sweep';

const { gap, ...size } = repertoire.armful;

// Sends the stack in his hands home from where he stands, the top one first, like cards. Gives back
// how many left: something may spill the others meanwhile.
export function* deal(act: Act): Steps<number> {
    const { carrying = [], zeroGravity } = act.context();
    const outcome = yield {
        type: 'send',
        pieces: carrying.toReversed(),
        path: zeroGravity === true ? 'straight' : 'disc',
        gap,
        held: true,
    };
    if (outcome === 'failed') {
        yield { type: 'drop' };
        return 0;
    }
    return gone(carrying, act.context());
}

function* scoopAndDeal(
    act: Act,
    pieces: readonly LoosePiece[],
    homeX: number,
): Steps<number> {
    act.say('armful');
    const outcome = yield {
        type: 'scoop',
        pieces: pieces.map(({ id }) => id),
        pace: 'run',
    };
    if (outcome === 'failed') {
        return 0;
    }
    const { monkeyX = 0 } = act.context();
    yield { type: 'face', direction: homeX < monkeyX ? 'left' : 'right' };
    return yield* deal(act);
}

// Several light pieces taken on the run, into a stack over his head, then dealt home.
export const armful: ShowNumber = (pieces, context) => {
    const swept =
        context.zeroGravity === true
            ? undefined
            : sweep(
                  pieces.filter(({ light }) => light),
                  context,
                  size,
              );
    const last = swept?.pieces.at(-1);
    return (
        swept &&
        last && {
            ...swept,
            run: (act) => scoopAndDeal(act, swept.pieces, last.homeX),
        }
    );
};
