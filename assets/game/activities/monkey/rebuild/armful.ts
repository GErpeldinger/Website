import type { Act } from '../../../brain/behaviour';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import type { Outcome } from '../../../ports/motor';
import { pathHome } from './path_home';
import repertoire from './repertoire.json';
import type { ShowNumber, Steps } from './show_number';
import { gone } from './state';
import { sweep, type SweepSize } from './sweep';

const { gap, last: fewest, ...size } = repertoire.armful;

// The last light pieces are one trip rather than one each: fewer will do, and from anywhere. Those
// he has already tried are still to do, so they count.
const sizeFor = (loose: readonly LoosePiece[]): SweepSize => {
    const lights = loose.filter(({ light }) => light).length;
    return lights <= size.most
        ? { least: fewest, most: lights, reach: Infinity }
        : size;
};

// Sends the stack in his hands home from where he stands, the top one first, like cards, but for the
// ones to be `kept`. Gives back how many left: something may spill the others meanwhile.
export function* deal(act: Act, kept: readonly number[] = []): Steps<number> {
    const context = act.context();
    const { carrying = [] } = context;
    const dealt = carrying.filter((id) => !kept.includes(id));
    if (dealt.length === 0) {
        return 0;
    }
    const outcome = yield {
        type: 'send',
        pieces: dealt.toReversed(),
        path: pathHome('disc', context),
        gap,
        held: true,
    };
    if (outcome === 'failed') {
        yield { type: 'drop' };
        return 0;
    }
    return gone(dealt, act.context());
}

// Takes them on the run, then turns to the home of the last one, which leaves first.
export function* gather(
    act: Act,
    pieces: readonly LoosePiece[],
): Steps<Outcome> {
    const outcome = yield {
        type: 'scoop',
        pieces: pieces.map(({ id }) => id),
        pace: 'run',
    };
    const { monkeyX = 0 } = act.context();
    const homeX = pieces.at(-1)?.homeX ?? monkeyX;
    if (outcome === 'done') {
        yield { type: 'face', direction: homeX < monkeyX ? 'left' : 'right' };
    }
    return outcome;
}

// How the stack in his hands goes home, given what he went for.
type Ending = (act: Act, pieces: readonly LoosePiece[]) => Steps<number>;

function* scoopAnd(
    ending: Ending,
    act: Act,
    pieces: readonly LoosePiece[],
): Steps<number> {
    act.say('armful');
    if ((yield* gather(act, pieces)) !== 'done') {
        return 0;
    }
    // Nothing goes wrong where nothing weighs: the gags need the ground.
    return act.context().zeroGravity === true
        ? yield* deal(act)
        : yield* ending(act, pieces);
}

// Several light pieces taken on the run, into a stack over his head, then sent home by that `ending`,
// which may not suit them.
export const armfulThat =
    (
        ending: Ending,
        suits: (pieces: readonly LoosePiece[]) => boolean = () => true,
    ): ShowNumber =>
    (pieces, context) => {
        const swept =
            context.zeroGravity === true
                ? undefined
                : sweep(
                      pieces.filter(({ light }) => light),
                      context,
                      sizeFor(context.loosePieces ?? pieces),
                  );
        return swept && suits(swept.pieces)
            ? { ...swept, run: (act) => scoopAnd(ending, act, swept.pieces) }
            : undefined;
    };

export const armful = armfulThat((act) => deal(act));
