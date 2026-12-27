import type { Pace } from '../ports/monkey';
import type { Outcome } from '../ports/motor';
import { approach } from './carrying';
import type { MoveContext } from './move';
import { tween } from './tween';
import { walkTo } from './walking';

// How he strains: how many times he lifts the edge, how far in radians, all in `ms`.
export interface Strain {
    lifts: number;
    angle: number;
    ms: number;
    pace?: Pace;
}

// Each lift goes past the top it is held at: it stays there for the time between.
const PAST_TOP = 1.5;

// Takes a piece by the near edge, gets that edge off the floor, and gives up: it falls back.
export function* strain(
    context: MoveContext,
    id: number,
    { lifts, angle: most, ms, pace }: Strain,
): Generator<void, Outcome> {
    const { world, elapsed, hands, stance } = context;
    const lying = world().piece(id);
    const taken = yield* approach(context, id, { pace, grip: 'strain' });
    if (!taken || !lying) {
        return 'failed';
    }
    const { offset: from, angle } = taken;
    // Right on it, when the page is too narrow for him to stand beside it: he turns to the right.
    const way = Math.sign(from.x) || 1;
    stance.facing = way === 1 ? 'right' : 'left';
    // It turns about its far bottom corner: from there to its centre, as it lies.
    const x = (-way * lying.width) / 2;
    const y = -lying.height / 2;
    const lifting = tween(ms, elapsed, (t) => {
        const lift = Math.abs(Math.sin(t * lifts * Math.PI)) * PAST_TOP;
        const turn = way * most * Math.min(1, lift);
        const cos = Math.cos(turn);
        const sin = Math.sin(turn);
        hands.hold(
            id,
            {
                x: from.x - x + x * cos - y * sin,
                y: from.y - y + x * sin + y * cos,
            },
            angle + turn,
            'strain',
        );
    });
    while (hands.holding(id)) {
        if (lifting.next().done === true) {
            hands.drop();
            return 'done';
        }
        yield;
    }
    return 'failed';
}

// Takes a piece by the edge nearest its home and pulls it along the floor until it is under it. It
// is still in his hands then.
export function* drag(
    context: MoveContext,
    id: number,
    pace?: Pace,
): Generator<void, Outcome> {
    const { world, hands } = context;
    const lying = world().piece(id);
    const side = lying && lying.home.x < lying.position.x ? -1 : 1;
    const taken = yield* approach(context, id, {
        pace: 'run',
        grip: 'drag',
        side,
    });
    if (!taken) {
        return 'failed';
    }
    const { home, offset } = taken;
    const outcome = yield* walkTo(
        context,
        () => hands.holding(id) && { x: home.x - offset.x },
        pace,
    );
    if (outcome === 'failed') {
        hands.drop();
    }
    return outcome;
}
