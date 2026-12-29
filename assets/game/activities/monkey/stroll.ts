import { defineBehaviour, type Context } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { sitThere } from './rest/seat';

// Asked about every 11 s while he has nothing to do: a visitor who only looks sees it within a minute, then
// every 3 minutes or so.
const QUIET_MS = 30_000;
const COOLDOWN_MS = 120_000;

// The roof most of the time, where there is one: it is the best view.
const ROOF = 0.7;

type Perches = NonNullable<Context['perches']>;

const pick = (perches: Perches, roll: number): Perches[number] | undefined => {
    const far = perches.filter((perch) => perch.far === true);
    const [among, part] =
        far.length > 0 && roll < ROOF ? [far, roll / ROOF] : [perches, roll];
    return among[Math.floor(part * among.length)];
};

const canClimb = ({
    onFloor,
    free,
    hasCigarette,
    inBackground,
    perches = [],
    quietFor = 0,
    reducedMotion,
    seats = [],
    zeroGravity,
}: Context): boolean =>
    perches.length > 0 &&
    quietFor >= QUIET_MS &&
    (onFloor === true || seats.length > 0) &&
    free === true &&
    hasCigarette === true &&
    inBackground === false &&
    reducedMotion === false &&
    zeroGravity === false;

// Now and then he climbs somewhere for the view, from the floor or from another place, and sits there
// for a while. It fills idle time, before a smoke on his feet (0).
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'ambient',
    priority: 1,
    triggers: [],
    cooldown: COOLDOWN_MS,
    canStart: canClimb,
    *run(_context, act) {
        const { perches = [], roll = 0 } = act.context();
        const to = pick(perches, roll);
        if (to && (yield { type: 'go', to: { rest: to } }) === 'done') {
            yield* sitThere(act);
            const { monkeyX, onFloor } = act.context();
            if (monkeyX !== undefined && onFloor === false) {
                yield { type: 'go', to: { x: monkeyX }, pace: 'walk' };
            }
        }
    },
});
