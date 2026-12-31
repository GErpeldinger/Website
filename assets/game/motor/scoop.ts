import type { Pace } from '../ports/monkey';
import type { Outcome } from '../ports/motor';
import { lift, REACH_OUT } from './carrying';
import type { MoveContext } from './move';
import { runPast } from './run_past';

// How near a piece he takes it, across, in his own px.
const REACH = 30;

// Takes loose pieces on the run, each going up to the stack as he makes for the next. The ones he
// already has count: these go on top.
export function* scoop(
    context: MoveContext,
    pieces: readonly number[],
    pace?: Pace,
): Generator<void, Outcome> {
    const { hands, body } = context;
    let lifts: Generator<void>[] = [];
    const run = runPast(context, pieces, pace, {
        near: () => REACH * body().scale,
        going: (id, { position }) => {
            const ahead = Math.abs(position.x - body().position.x);
            if (ahead <= (REACH + REACH_OUT) * body().scale) {
                hands.aim(id);
            }
        },
        passing: (id) => {
            const taken = hands.take(id);
            if (taken) {
                lifts.push(lift(context, taken));
            }
        },
    });
    let held = hands.pieces.length;
    for (;;) {
        const arrived = run.next().done === true;
        lifts = lifts.filter((each) => each.next().done !== true);
        const now = hands.pieces.length;
        if (now < held) {
            // Something spilled them.
            body().halt();
            return 'failed';
        }
        held = now;
        if (arrived && lifts.length === 0) {
            return held > 0 ? 'done' : 'failed';
        }
        yield;
    }
}
