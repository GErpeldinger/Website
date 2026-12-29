import type { Context } from '../../../brain/behaviour';

// What he does with nothing to do, looking at what passes included. His rest in the armchair starts and
// ends with a walk, so it only counts once he is there.
const RESTS: readonly string[] = [
    'monkey/smoke',
    'monkey/perch',
    'monkey/watch_airliner',
    'monkey/duck',
    'monkey/watch_squirrel',
];
const SEATED_RESTS: readonly string[] = [...RESTS, 'monkey/sit'];

// He is at rest, on his feet or seated, wherever he is, but not hanging from a piece: what passes
// by may have all his attention.
export const isIdle = ({
    free,
    grounded,
    seated,
    zeroGravity,
    running = [],
}: Context): boolean => {
    const rests = seated === true ? SEATED_RESTS : RESTS;
    return (
        free === true &&
        zeroGravity === false &&
        grounded === true &&
        running.every((id) => rests.includes(id))
    );
};
