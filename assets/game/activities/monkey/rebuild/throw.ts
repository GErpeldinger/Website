import { wait, type Context, type Step } from '../../../brain/behaviour';
import type { DeliveryPath, MonkeyRequest } from '../../../ports/monkey';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import type { Outcome } from '../../../ports/motor';
import repertoire from './repertoire.json';

const { across, rest } = repertoire.throw;

// How the piece in his hands would fly home from where he stands: pushed straight where nothing
// weighs, like a frisbee when it is light and home is far. Undefined when he had better walk it.
export const flightHome = (
    { homeX, light }: LoosePiece,
    { monkeyX = 0, zeroGravity }: Context,
): DeliveryPath | undefined =>
    zeroGravity === true
        ? 'straight'
        : light && Math.abs(homeX - monkeyX) >= across
          ? 'disc'
          : undefined;

// How a piece flies home from wherever it is: high and turning, or straight where nothing weighs and
// under reduced motion.
export const homeward = ({
    reducedMotion,
    zeroGravity,
}: Context): DeliveryPath =>
    reducedMotion === false && zeroGravity !== true ? 'arc' : 'straight';

// He turns to its home and lets it go, then stays so for a moment: the throw has to be seen.
export function* throwHome(
    { id, homeX }: LoosePiece,
    path: DeliveryPath,
    { monkeyX = 0 }: Context,
): Generator<Step<MonkeyRequest>, Outcome, Outcome> {
    yield { type: 'face', direction: homeX < monkeyX ? 'left' : 'right' };
    const outcome = yield { type: 'send', pieces: [id], path, gap: 0 };
    yield wait(rest);
    return outcome;
}
