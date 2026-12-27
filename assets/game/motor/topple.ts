import type { Outcome } from '../ports/motor';
import type { MoveContext } from './move';
import { apart } from './stack';
import { tween } from './tween';

// How fast the pieces go on apart as they fall, in px per step for each px they are apart already.
const SPREAD = 0.05;

// His stack comes apart, then falls around him.
export function* topple(
    { elapsed, hands }: MoveContext,
    ms: number,
): Generator<void, Outcome> {
    const stack = hands.pieces.map((id) => hands.holding(id));
    if (stack.length === 0) {
        return 'failed';
    }
    yield* tween(ms, elapsed, (t) => {
        for (const [level, carried] of stack.entries()) {
            if (carried) {
                const { id, offset } = carried;
                const { x, angle } = apart(level);
                hands.hold(id, { x: offset.x + x * t, y: offset.y }, angle * t);
            }
        }
    });
    hands.drop((level) => ({ x: apart(level).x * SPREAD, y: 0 }));
    return 'done';
}
