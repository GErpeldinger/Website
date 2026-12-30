import { MONKEY_HEIGHT } from '../physics/bodies';
import type { MonkeyBody } from '../physics/monkey_body';
import { own } from '../physics/world';
import { WALL_MARGIN, type Pace } from '../ports/monkey';
import { ARM, isAtArm, isLevel } from '../ports/monkey_cigarette';
import type { Outcome } from '../ports/motor';
import { journey } from './journey';
import { hang } from './hanging';
import type { MoveContext } from './move';

// His own px per 60 Hz step, from the prototype.
const SPEEDS: Record<Pace, number> = {
    walk: 3,
    run: 6.5,
    // After his cigarette in the visitor's hand: the prototype's 4.2.
    chase: 4.2,
};
// A target that moves this far on the page makes him turn to the new spot.
const RETARGET = 8;
// On his way down from the top of the page, he hangs from it for this long, in ms, then drops.
const HANG_MS = 250;
// Upright on his feet again: within this many radians of vertical.
const UPRIGHT = 0.05;

// Where to walk to: the x that gravity asks for, and the y only a swim reaches.
export interface Target {
    x: number;
    y?: number | undefined;
}

// Whether a goal he knows of must be set again for a target that may have moved.
export const retargets = (known: number, wanted: number): boolean =>
    Math.abs(known - wanted) > RETARGET;

const hasMoved = (from: Target, { x, y }: Target): boolean =>
    retargets(from.x, x) || (y !== undefined && retargets(from.y ?? y, y));

type Goal = Target & { body: MonkeyBody };

// The body is another one when the page was measured again: it starts over.
const isSame = (from: Goal | undefined, to: Goal): boolean =>
    from?.body === to.body && !hasMoved(from, to);

// On his feet on top of the page, and not leaving it.
const isUp = ({ world, body }: MoveContext): boolean => {
    const { grounded, isUp: high, leaving } = body();
    return grounded && high && !leaving && !world().zeroGravity;
};

// As near to it as he can be.
const isOver = ({ body }: MoveContext, x: number | undefined): boolean =>
    x !== undefined && Math.abs(x - body().position.x) <= body().arrival;

// The road is where he walks to: up there, he goes down once over it, or at once at a run.
const goesDown = (context: MoveContext, pace: Pace, x?: number): boolean =>
    isUp(context) && (pace === 'run' || isOver(context, x));

// Where he can be, the nearest to a target.
const inPage = ({ world, body }: MoveContext, { x, y }: Target): Target => {
    const { width, floor } = world().bounds;
    const { scale } = body();
    const half = (MONKEY_HEIGHT / 2) * scale;
    const margin = WALL_MARGIN * scale;
    return {
        x: Math.max(margin, Math.min(width - margin, x)),
        y:
            y === undefined
                ? undefined
                : Math.max(half, Math.min(floor - half, y)),
    };
};

// Down to the floor hold by hold at a calm pace. In a hurry, or with no way, one level down: he hangs from
// the edge under him if there is room for it, and lands on what comes next. Whether his way down, if he took
// one, went well.
function* climbDown(
    context: MoveContext,
    pace: Pace,
): Generator<void, boolean> {
    const isFine =
        pace !== 'walk' || (yield* journey(context, () => 'down')) === 'done';
    if (context.world().edgeBelow) {
        yield* hang(context, HANG_MS);
    }
    // His hands took him from there already, or they are full.
    context.world().stepDown();
    return isFine;
}

// `wary`, he goes down once more only if the last time went well: what caught him on his way would catch him again.
const descents = (
    context: MoveContext,
    pace: Pace,
    wary: boolean,
): (() => Generator<void, boolean>) => {
    let isCaught = false;
    return function* () {
        if (isCaught) {
            return false;
        }
        isCaught = !(yield* climbDown(context, pace)) && wary;
        return true;
    };
};

// Walks to what `target` says, which may move, and ends once he is there. In zero gravity he
// swims, to its `y` too (without one, at his height). Over it, up on the page, he goes down from edge to
// edge; running, from where he is. Not when he `stays` up there.
export function* walkTo(
    context: MoveContext,
    target: () => Target | undefined,
    asked?: Pace,
    { stays, wary }: { stays?: boolean; wary?: boolean } = {},
): Generator<void, Outcome> {
    let goal: Goal | undefined;
    // Not a default of the parameter: the director's free JSON may hold a null.
    const pace = asked ?? 'walk';
    context.stance.pace = pace;
    const goDown = descents(context, pace, wary === true);
    for (;;) {
        if (stays) {
            if (isOver(context, goal?.x)) {
                context.body().halt();
                return 'done';
            }
        } else if (goesDown(context, pace, goal?.x)) {
            if (!(yield* goDown())) {
                context.body().halt();
                return 'failed';
            }
            goal = undefined;
        }
        const wanted = target();
        const body = context.body();
        if (wanted === undefined) {
            body.halt();
            return 'failed';
        }
        const { x, y } = inPage(context, wanted);
        const next = { body, x, y };
        if (!isSame(goal, next)) {
            body.goTo(x, SPEEDS[pace], y);
            goal = next;
        }
        if (body.blocked) {
            body.halt();
            context.world().climb.lose('blocked');
            return 'failed';
        }
        if (body.destination === undefined) {
            return 'done';
        }
        yield;
    }
}

// His cigarette lies up there with him, at arm's length or behind him. By his hands, only at arm's length: he
// hangs on his way down too.
const isAtHand = ({ world, body }: MoveContext): boolean => {
    const lies = world().cigarette();
    const { grounded, hanging, heading, onFloor, position, scale, top } =
        body();
    const cigarette = lies && own(lies, scale);
    const head = own({ x: position.x, y: top }, scale);
    if (cigarette && hanging) {
        return isAtArm(cigarette, head);
    }
    if (!cigarette || !grounded || onFloor || !isLevel(cigarette, head)) {
        return false;
    }
    const dx = cigarette.x - head.x;
    return Math.abs(dx) <= ARM || Math.sign(dx) === -heading;
};

// Whether the visitor has taken him since it was last asked.
const grabs = ({ world }: MoveContext): (() => boolean) => {
    let held = world().monkeyHeld;
    return () => {
        const before = held;
        held = world().monkeyHeld;
        return held && !before;
    };
};

// The same walk, cut short where he is as soon as `isOver`.
export function* unless(
    context: MoveContext,
    walk: Generator<void, Outcome>,
    isOver: () => boolean,
): Generator<void, Outcome> {
    while (!isOver()) {
        const step = walk.next();
        if (step.done) {
            return step.value;
        }
        yield;
    }
    // Climbing, he lets go.
    walk.return('done');
    context.body().halt();
    return 'done';
}

// The same walk, cut short once the visitor takes him, or his cigarette changes hands. To one that lies, also
// once a loose piece is in his way (unless he goes `past` them), or he is where he can take it.
export function* warily(
    context: MoveContext,
    walk: Generator<void, Outcome>,
    past = false,
): Generator<void, Outcome> {
    const { world } = context;
    const held = world().cigaretteHeld;
    const isGrabbed = grabs(context);
    return yield* unless(
        context,
        walk,
        () =>
            isGrabbed() ||
            world().cigaretteHeld !== held ||
            (!held &&
                ((!past && world().inHisWay().length > 0) ||
                    isAtHand(context))),
    );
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
