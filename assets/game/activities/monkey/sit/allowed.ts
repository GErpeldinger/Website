import type { Context } from '../../../brain/behaviour';
import { piecesOut } from '../rebuild/state';

// Where he sits, by its name in the scene.
export const SEAT = 'armchair';

// There is a seat to go to, nothing is left to do on the page, he has his cigarette lit, as he goes
// there to smoke it, and he has both feet on the ground.
export const canSit = (context: Context): boolean =>
    context.places?.includes(SEAT) === true &&
    context.inBackground === false &&
    context.free === true &&
    context.zeroGravity === false &&
    context.hasCigarette === true &&
    context.reducedMotion === false &&
    piecesOut(context) === 0;
