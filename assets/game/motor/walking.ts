import { MONKEY_HEIGHT } from '../physics/bodies';
import type { MonkeyBody } from '../physics/monkey_body';
import { WALL_MARGIN, type Pace } from '../ports/monkey';
import type { Outcome } from '../ports/motor';
import { hang } from './hanging';
import type { MoveContext } from './move';

// Pixels per 60 Hz step, from the prototype.
const SPEEDS: Record<Pace, number> = {
    walk: 3,
    run: 6.5,
    // After his cigarette in the visitor's hand: the prototype's 4.2.
    chase: 4.2,
};
// A target that moves this far makes him turn to the new spot.
const RETARGET = 8;
// In a hurry on top of the page, he hangs from it for this long, in ms, then drops.
const HANG_MS = 250;
// Upright on his feet again: within this many radians of vertical.
const UPRIGHT = 0.05;

// Where to walk to: the x that gravity asks for, and the y only a swim reaches.
export interface Target {
    x: number;
    y?: number;
}

// Whether a goal he knows of must be set again for a target that may have moved.
export const retargets = (known: number, wanted: number): boolean =>
    Math.abs(known - wanted) > RETARGET;

// On his feet on top of the page, with an edge under them to hang from, and nothing in his hands.
const isOverEdge = ({ world, body, hands }: MoveContext): boolean =>
    world().edgeBelow && body().grounded && hands.pieces.length === 0;

// Walks to what `target` says, which may move, and ends once he is there. In zero gravity he
// swims, to its `y` too (without one, at his height). Running, he takes the short way down from the
// page: he hangs from what he stands on, and drops.
export function* walkTo(
    context: MoveContext,
    target: () => Target | undefined,
    asked?: Pace,
): Generator<void, Outcome> {
    let goal: { body: MonkeyBody; x: number; y?: number } | undefined;
    // Not a default of the parameter: the director's free JSON may hold a null.
    const pace = asked ?? 'walk';
    context.stance.pace = pace;
    for (;;) {
        if (pace === 'run' && isOverEdge(context)) {
            yield* hang(context, HANG_MS);
            goal = undefined;
        }
        const wanted = target();
        const body = context.body();
        if (wanted === undefined) {
            body.halt();
            return 'failed';
        }
        const { width, floor } = context.world().bounds;
        const x = Math.max(
            WALL_MARGIN,
            Math.min(width - WALL_MARGIN, wanted.x),
        );
        const y =
            wanted.y === undefined
                ? undefined
                : Math.max(
                      MONKEY_HEIGHT / 2,
                      Math.min(floor - MONKEY_HEIGHT / 2, wanted.y),
                  );
        // The body is another one when the page was measured again: it starts over.
        if (
            goal?.body !== body ||
            retargets(goal.x, x) ||
            (y !== undefined && retargets(goal.y ?? y, y))
        ) {
            body.goTo(x, SPEEDS[pace], y);
            goal = { body, x, y };
        }
        if (body.blocked) {
            body.halt();
            return 'failed';
        }
        if (body.destination === undefined) {
            return 'done';
        }
        yield;
    }
}

// The same walk, cut short once a loose piece is in his way to his cigarette, or the visitor has it.
export function* warily(
    { world, body }: MoveContext,
    walk: Generator<void, Outcome>,
): Generator<void, Outcome> {
    while (!world().cigaretteHeld && world().inHisWay().length === 0) {
        const step = walk.next();
        if (step.done) {
            return step.value;
        }
        yield;
    }
    body().halt();
    return 'done';
}

// Waits until he is upright on his feet, and out of the visitor's hand.
export function* stand({ world, body }: MoveContext): Generator<void, Outcome> {
    for (;;) {
        const { grounded, angle } = body();
        if (!world().monkeyHeld) {
            if (grounded && Math.abs(angle) < UPRIGHT) {
                return 'done';
            }
            // Nothing brings him down any more.
            if (!grounded && world().zeroGravity) {
                return 'failed';
            }
        }
        yield;
    }
}
