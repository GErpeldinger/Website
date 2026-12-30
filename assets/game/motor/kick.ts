import { MONKEY_WIDTH } from '../physics/bodies';
import type { DeliveryPath, Pace } from '../ports/monkey';
import type { Outcome } from '../ports/motor';
import type { MoveContext } from './move';
import { runPast } from './run_past';

// How long his leg is up, in ms: the art's kick lasts as long.
const SWING = 180;

// Kicks loose pieces home as he runs past them, each once his side meets its own and his leg is down
// again: every kick shows. One that no longer has room in the air is left where it lies.
export function* kick(
    context: MoveContext,
    pieces: readonly number[],
    path: DeliveryPath,
    pace?: Pace,
): Generator<void, Outcome> {
    const { world, body, hands, stance, elapsed, mostFlying } = context;
    let swing = 0;
    let outcome: Outcome = 'failed';
    const run = runPast(context, pieces, pace, {
        near: ({ width }) => (width + MONKEY_WIDTH * body().scale) / 2,
        ready: () => stance.pose !== 'kick',
        passing: (id, { position }) => {
            if (world().flying.length >= mostFlying) {
                return;
            }
            // He may be looking the other way, with no step to take towards it.
            stance.facing = position.x < body().position.x ? 'left' : 'right';
            if (hands.send(id, path)) {
                outcome = 'done';
                swing = SWING;
                stance.pose = 'kick';
            }
        },
    });
    for (;;) {
        const arrived = run.next().done === true;
        if (swing <= 0) {
            stance.pose = 'stand';
            if (arrived) {
                return outcome;
            }
        }
        yield;
        swing -= elapsed();
    }
}
