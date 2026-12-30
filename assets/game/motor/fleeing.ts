import type { Outcome } from '../ports/motor';
import type { MoveContext } from './move';
import { unless } from './walking';

// The run away from a bomb. With none left it ends once he hardly gets anywhere: pushing a heap of pieces, he
// would go on for as long as it gives.
export const fleeing = (
    context: MoveContext,
    run: Generator<void, Outcome>,
): Generator<void, Outcome> =>
    unless(
        context,
        run,
        () => context.body().heldUp && context.world().bombs().length === 0,
    );
