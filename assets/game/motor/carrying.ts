import { MONKEY_WIDTH } from '../physics/bodies';
import type { Pace } from '../ports/monkey';
import type { Outcome } from '../ports/motor';
import { OVERHEAD, type Grip, type Hands } from './hands';
import type { Ending, MoveContext } from './move';
import { lerp, tween } from './tween';
import { walkTo, type Target } from './walking';

const LIFT_TIME = 250;
const TOSS_TIME = 300;
// How high a piece arcs on its way home.
const TOSS_ARC = 54;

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

// Walks up to a loose piece and takes it from beside it: from its middle he would push it. On the
// side he is on, unless told which. Undefined if it cannot be taken, or his hands are full.
export function* approach(
    context: MoveContext,
    id: number,
    { pace, grip, side }: { pace?: Pace; grip?: Grip; side?: -1 | 1 } = {},
): Generator<void, ReturnType<Hands['take']>> {
    const { world, body, hands } = context;
    let near: Side | undefined;
    const beside = (): Target | undefined => {
        const piece = world().piece(id);
        if (!piece || piece.pinned || piece.taken || piece.held) {
            return undefined;
        }
        const { x, y } = piece.position;
        near = sideOf(body().position.x, { x, width: piece.width }, near);
        const from = side ?? near.side;
        return { x: x + (from * (piece.width + MONKEY_WIDTH)) / 2, y };
    };
    return hands.piece !== undefined ||
        (yield* walkTo(context, beside, pace)) === 'failed'
        ? undefined
        : hands.take(id, grip);
}

// Walks to a loose piece, takes it and lifts it overhead.
export function* carry(
    context: MoveContext,
    id: number,
    pace?: Pace,
): Generator<void, Outcome> {
    const { elapsed, hands } = context;
    if (hands.piece !== undefined) {
        // His hands are full: with this piece, he has what he was asked for.
        return hands.piece === id ? 'done' : 'failed';
    }
    const taken = yield* approach(context, id, { pace });
    if (!taken) {
        return 'failed';
    }
    const { offset: from, angle } = taken;
    yield* tween(LIFT_TIME, elapsed, (t) => {
        hands.hold(
            { x: lerp(from.x, OVERHEAD.x, t), y: lerp(from.y, OVERHEAD.y, t) },
            // Upright by the time it is overhead: he puts it home the right way up.
            lerp(angle, 0, t),
        );
    });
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
    // The page measured again on the way: the piece is not his any more.
    const under = (y: number) => (): Target | undefined =>
        hands.holding(id) && { x: home.x - from.x, y };
    // His overhead piece at home, so the toss is short (under gravity only the x counts).
    let outcome = yield* walkTo(context, under(home.y - OVERHEAD.y), pace);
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
            {
                x: lerp(from.x, home.x - at.x, t),
                y:
                    lerp(from.y, home.y - at.y, t) -
                    Math.sin(t * Math.PI) * TOSS_ARC,
            },
            lerp(angle, 0, t),
        );
    });
    if (!hands.holding(id)) {
        return 'failed';
    }
    // His hands are free, and the request answered, before `item.restored` is heard: a listener
    // may ask for the next piece at once.
    hands.free();
    return {
        outcome: 'done',
        after: (): void => {
            world().restore(id);
        },
    };
}
