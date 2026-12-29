import { defineBehaviour } from '../../brain/behaviour';
import type { Point } from '../../events/game_events';
import type { MonkeyRequest } from '../../ports/monkey';
import type { Outcome } from '../../ports/motor';
import { sitThere } from './rest/seat';

interface Wish {
    to?: readonly (Point | undefined)[];
    by?: string | undefined;
}

// Up to the first of these places he has a way to, or to the nearest one.
function* climbTo(
    places: readonly (Point | undefined)[],
    by?: string,
): Generator<MonkeyRequest, boolean, Outcome> {
    for (const to of places) {
        if ((yield { type: 'go', to: { rest: to ?? 'near', by } }) === 'done') {
            return true;
        }
    }
    return false;
}

// The visitor lets go of him by an edge, or the director panel sends him up: he climbs to where he can
// stay, and sits there, smoking. With no way, he drops. Weaker than all that can call him, his own
// tidying (40) included.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'activity',
    priority: 35,
    triggers: ['monkey.dropped', 'climb.wished'],
    canStart: ({ hanging, nearHold, trigger }) =>
        hanging === true ||
        trigger?.name === 'climb.wished' ||
        nearHold?.() === true,
    restarts: true,
    *run({ trigger }, act) {
        const { to: places = [undefined], by }: Wish =
            trigger?.name === 'climb.wished' ? trigger.payload : {};
        const { monkeyX, onFloor } = act.context();
        if (by !== undefined && onFloor === false && monkeyX !== undefined) {
            yield { type: 'go', to: { x: monkeyX } };
        }
        if (yield* climbTo(places, by)) {
            yield* sitThere(act);
        }
    },
});
