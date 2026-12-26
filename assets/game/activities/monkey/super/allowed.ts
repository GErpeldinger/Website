import type { Context } from '../../../brain/behaviour';

// Whether he can turn super-monkey here: the flight is the whole point, so not under reduced
// motion, nor on a weak device. The search asks too: it gives up only where he can't.
export const superAllowed = ({ reducedMotion, deviceTier }: Context): boolean =>
    reducedMotion === false && deviceTier === 'full';
