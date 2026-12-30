import { wait, type Act } from '../../../brain/behaviour';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import { armfulThat, deal, gather } from './armful';
import { away } from './near';
import repertoire from './repertoire.json';
import type { Steps } from './show_number';

const { sway, look, reach } = repertoire.topple;

// The stack comes down on him. He looks at it, and picks up what still lies around him: from one end to
// the other, as it fell on both sides. What rolled off is for another number.
function* collapse(act: Act, pieces: readonly LoosePiece[]): Steps<number> {
    yield { type: 'topple', ms: sway };
    act.say('topple', undefined, { force: true });
    yield wait(look);
    const context = act.context();
    // As far apart as his stack was high.
    const { monkeyScale = 1 } = context;
    const fallen = (context.loosePieces ?? [])
        .filter(
            (each) =>
                pieces.some(({ id }) => id === each.id) &&
                away(each, context) <= reach * monkeyScale,
        )
        .toSorted((a, b) => a.x - b.x);
    return (yield* gather(act, fallen)) === 'done' ? yield* deal(act) : 0;
}

export const topple = armfulThat(collapse);
