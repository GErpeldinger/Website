import type { Context } from '../../../brain/behaviour';

// What he does with nothing to do, once he is there: his rest in the armchair starts with a walk.
const RESTS: readonly string[] = ['monkey/smoke', 'monkey/perch'];
const SEATED_RESTS: readonly string[] = [...RESTS, 'monkey/sit'];

// He is at rest, on his feet or seated, wherever he is, but not hanging from a piece: what crosses the
// sky may have all his attention.
// `but` is the behaviour that asks, once it runs.
export const isIdle = (
    { free, grounded, seated, zeroGravity, running = [] }: Context,
    but?: string,
): boolean => {
    const rests = seated === true ? SEATED_RESTS : RESTS;
    return (
        free === true &&
        zeroGravity === false &&
        grounded === true &&
        running.every((id) => id === but || rests.includes(id))
    );
};
