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
// These start with a climb: they are a rest once he sits up there.
const PERCHED_RESTS: readonly string[] = [
    ...RESTS,
    'monkey/climb_up',
    'monkey/stroll',
    'monkey/retreat',
];
// On a roof he is both.
const SEATED_RESTS: readonly string[] = [...PERCHED_RESTS, 'monkey/sit'];

// He has nothing to do, and the visitor has left everything alone for `quiet` ms: he may climb somewhere.
export const mayClimb = (
    {
        onFloor,
        free,
        hasCigarette,
        inBackground,
        quietFor = 0,
        reducedMotion,
        seats = [],
        zeroGravity,
    }: Context,
    quiet: number,
): boolean =>
    quietFor >= quiet &&
    (onFloor === true || seats.length > 0) &&
    free === true &&
    hasCigarette === true &&
    inBackground === false &&
    reducedMotion === false &&
    zeroGravity === false;

// He is at rest, on his feet or seated, wherever he is, but not hanging from a piece: what passes
// by may have all his attention.
export const isIdle = ({
    free,
    grounded,
    perched,
    seated,
    zeroGravity,
    running = [],
}: Context): boolean => {
    const rests =
        seated === true
            ? SEATED_RESTS
            : perched === true
              ? PERCHED_RESTS
              : RESTS;
    return (
        free === true &&
        zeroGravity === false &&
        grounded === true &&
        running.every((id) => rests.includes(id))
    );
};
