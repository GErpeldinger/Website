import type { Act, Context } from '../../../brain/behaviour';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import { away, closeness } from './near';
import repertoire from './repertoire.json';
import type { ShowNumber, Steps } from './show_number';

const { across, beside } = repertoire.roll;

// He is on the side away from its home.
const isBehind = (
    { x, homeX }: LoosePiece,
    { monkeyX = 0 }: Context,
): boolean => Math.sign(monkeyX - x) === Math.sign(x - homeX);

// He gets behind it, then sends it off with a kick.
function* rollOff(act: Act, piece: LoosePiece): Steps<number> {
    const { id, x, homeX } = piece;
    const { monkeyScale = 1 } = act.context();
    act.say('roll');
    if (!isBehind(piece, act.context())) {
        yield {
            type: 'go',
            to: { x: x + Math.sign(x - homeX) * beside * monkeyScale },
            pace: 'run',
            through: true,
        };
        // A blast on the way there moves it, or him.
        const now = act.context();
        const found = now.loosePieces?.find((each) => each.id === id);
        if (!found?.onFloor || !isBehind(found, now)) {
            return 0;
        }
    }
    const outcome = yield {
        type: 'kick',
        pieces: [id],
        path: 'roll',
        pace: 'run',
    };
    return outcome === 'done' ? 1 : 0;
}

// The round piece, on the floor and far enough from home to be seen rolling.
export const rollHome: ShowNumber = (pieces, context) => {
    const piece =
        context.zeroGravity === true
            ? undefined
            : pieces.find(
                  ({ round, onFloor, x, homeX }) =>
                      round && onFloor && Math.abs(homeX - x) >= across,
              );
    return (
        piece && {
            pieces: [piece],
            fit: closeness(away(piece, context)),
            run: (act) => rollOff(act, piece),
        }
    );
};
