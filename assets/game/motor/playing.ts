import type { Outcome } from '../ports/motor';
import type { Move, MoveContext } from './move';

// A pointer left on a card isn't a visitor who looks: he waits this long in all, in ms.
const PATIENCE = 20_000;

// He plays the row of cards from its top edge: it moves in the frame his arms do. Whatever disturbs him, a
// lost cigarette included, he lets go of it.
export const play = (
    { world, body, elapsed, stance, accordion }: MoveContext,
    ms: number,
): Move => {
    const row = accordion();
    const letGo = (): void => {
        stance.pose = 'stand';
        stance.row = undefined;
        row?.rest();
    };
    // A page measured again has him on the floor.
    const goesOn = (): boolean =>
        world().monkeyFree &&
        !world().zeroGravity &&
        world().cigaretteState === 'lit' &&
        world().bombs().length === 0 &&
        body().grounded &&
        !body().onFloor;
    function* tune(): Generator<void, Outcome> {
        let left = ms;
        let patience = PATIENCE;
        for (let passed = 0; ; passed = elapsed()) {
            const reach = goesOn() ? row?.play(passed) : undefined;
            if (!reach) {
                return 'failed';
            }
            // The visitor is at a card: he waits, with that card open.
            if (reach.watched) {
                patience -= passed;
            } else {
                left -= passed;
            }
            if (patience <= 0) {
                return 'failed';
            }
            if (left <= 0) {
                return 'done';
            }
            const { position, scale } = body();
            stance.pose = 'play';
            stance.facing = 'right';
            stance.row = {
                from: (reach.from - position.x) / scale,
                to: (reach.to - position.x) / scale,
            };
            yield;
        }
    }
    return {
        steps: (function* (): Generator<void, Outcome> {
            const outcome = yield* tune();
            letGo();
            return outcome;
        })(),
        cut: letGo,
    };
};
