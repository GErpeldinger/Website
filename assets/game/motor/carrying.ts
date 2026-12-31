import { MONKEY_WIDTH } from '../physics/bodies';
import type { Pace } from '../ports/monkey';
import type { Outcome } from '../ports/motor';
import type { Carried } from './hands';
import type { Ending, MoveContext } from './move';
import { looseNow } from './run_past';
import { OVERHEAD } from './stack';
import { lerp, tween } from './tween';
import { walkTo, type Target } from './walking';

const LIFT_TIME = 250;
const TOSS_TIME = 300;
// How high a piece arcs on its way home, in his own px.
const TOSS_ARC = 54;

// He holds out a hand to a piece from this far, in his own px, once they would touch.
export const REACH_OUT = 26;

// The side of a piece he takes it from, and where the piece was when he chose it.
interface Side {
    side: -1 | 1;
    at: number;
}

// The side he is on, kept until the piece moves by more than its width: wedged at its middle, he
// would otherwise turn back at every step.
export const sideOf = (
    him: number,
    { x, width }: { x: number; width: number },
    chosen?: Side,
): Side =>
    chosen && Math.abs(x - chosen.at) <= width
        ? chosen
        : { side: him < x ? -1 : 1, at: x };

// Walks up to a loose piece and takes it from beside it, on the side he is on: from its middle he would
// push it. Undefined if it cannot be taken.
function* approach(
    context: MoveContext,
    id: number,
    pace: Pace | undefined,
): Generator<void, Carried | undefined> {
    const { world, body, hands } = context;
    let near: Side | undefined;
    const beside = (): Target | undefined => {
        const piece = looseNow(world(), id);
        if (!piece) {
            return undefined;
        }
        const { x, y } = piece.position;
        const { position, scale } = body();
        near = sideOf(position.x, { x, width: piece.width }, near);
        const apart = (piece.width + MONKEY_WIDTH * scale) / 2;
        if (Math.abs(x - position.x) <= apart + REACH_OUT * scale) {
            hands.aim(id);
        }
        return { x: x + near.side * apart, y };
    };
    return (yield* walkTo(context, beside, pace)) === 'failed'
        ? undefined
        : hands.take(id);
}

// Brings a piece he took up to its place in the stack, upright by the time it is there: he puts it
// home the right way up.
export function* lift(
    { elapsed, hands }: MoveContext,
    { id, offset: from, angle }: Carried,
): Generator<void> {
    const to = hands.slot(id);
    yield* tween(LIFT_TIME, elapsed, (t) => {
        hands.hold(
            id,
            { x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t) },
            lerp(angle, 0, t),
        );
    });
}

// Walks to a loose piece, takes it and lifts it overhead.
export function* carry(
    context: MoveContext,
    id: number,
    pace?: Pace,
): Generator<void, Outcome> {
    const { hands } = context;
    if (hands.pieces.length > 0) {
        // His hands are full: with this piece, he has what he was asked for.
        return hands.holding(id) ? 'done' : 'failed';
    }
    const taken = yield* approach(context, id, pace);
    if (!taken) {
        return 'failed';
    }
    yield* lift(context, taken);
    return hands.holding(id) ? 'done' : 'failed';
}

// Walks until the piece he holds is under its home, and throws it up there.
export function* place(
    context: MoveContext,
    id: number,
    pace?: Pace,
): Generator<void, Ending> {
    const { world, body, elapsed, hands } = context;
    const carried = hands.holding(id);
    if (!carried) {
        return 'failed';
    }
    const { home, offset: from, angle } = carried;
    const { scale } = body();
    // The page measured again on the way: the piece is not his any more.
    const under = (y: number) => (): Target | undefined =>
        hands.holding(id) && { x: home.x, y };
    // His overhead piece at home, so the toss is short (under gravity only the x counts).
    let outcome = yield* walkTo(
        context,
        under(home.y - OVERHEAD.y * scale),
        pace,
    );
    // Where a floating bomb blocks that spot (pinned pieces let him through) he falls back to the
    // floor under home, where he stands in gravity, and the toss then reads as the usual one.
    if (outcome === 'failed' && world().zeroGravity) {
        outcome = yield* walkTo(context, under(world().bounds.floor), pace);
    }
    if (outcome === 'failed') {
        return 'failed';
    }
    yield* tween(TOSS_TIME, elapsed, (t) => {
        const at = body().position;
        hands.hold(
            id,
            {
                x: lerp(from.x, home.x - at.x, t),
                y:
                    lerp(from.y, home.y - at.y, t) -
                    Math.sin(t * Math.PI) * TOSS_ARC * scale,
            },
            lerp(angle, 0, t),
        );
    });
    if (!hands.holding(id)) {
        return 'failed';
    }
    // His hands are free, and the request answered, before `item.restored` is heard: a listener
    // may ask for the next piece at once.
    hands.free(id);
    return {
        outcome: 'done',
        after: (): void => {
            world().restore(id);
        },
    };
}
