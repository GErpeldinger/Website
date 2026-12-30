import type { MonkeyBody } from '../physics/monkey_body';
import type { PhysicsWorld } from '../physics/world';
import { withinReach } from '../ports/monkey_cigarette';
import type { Outcome } from '../ports/motor';
import type { MoveContext } from './move';

// Flying, he has the cigarette once it is within this of his centre, in his own px: a little more than half his
// height, so one that lies on the floor is reached too.
const CATCH = 40;

// Both in his own px.
interface Leap {
    vx: number;
    vy: number;
    reach?: number;
    top?: true;
}

// The cigarette he dropped is within `reach` of the top of his head.
const isWithin = (
    world: PhysicsWorld,
    body: MonkeyBody,
    reach: number | undefined,
): boolean => {
    const view = world.cigarette();
    return (
        reach !== undefined &&
        view !== undefined &&
        withinReach(
            view,
            { x: body.position.x, y: body.top },
            reach * body.scale,
        )
    );
};

// Leaves his feet at this speed and ends once he is back on them, or in the air when told so. He can
// only jump from them.
export function* jump(
    { world, body }: MoveContext,
    { vx, vy, reach, top }: Leap,
): Generator<void, Outcome> {
    if (!body().grounded) {
        return 'failed';
    }
    body().launch(vx, vy);
    // The world's step comes before the next poll: he has left the ground by then.
    let { y } = body().position;
    for (;;) {
        yield;
        const before = y;
        ({ y } = body().position);
        if (
            body().grounded ||
            isWithin(world(), body(), reach) ||
            // Not when he has not moved: a fast display polls between two steps.
            (top === true && y > before)
        ) {
            return 'done';
        }
        // Nothing brings him down any more.
        if (world().zeroGravity) {
            return 'failed';
        }
    }
}

// Goes for the cigarette wherever it is taken, and stops dead once upon it. A page measured again
// gives him his cigarette back, which ends it too.
export function* fly(context: MoveContext): Generator<void, Outcome> {
    for (let started = false; ; started = true) {
        const body = context.body();
        const world = context.world();
        const at = world.cigarette();
        // Grabbed while he transformed: taking off, the flight would overwrite the throw.
        if (!at || world.monkeyHeld || (started && !body.flying)) {
            body.halt();
            return 'failed';
        }
        if (withinReach(at, body.position, CATCH * body.scale)) {
            body.halt();
            return 'done';
        }
        body.fly(at);
        yield;
    }
}
