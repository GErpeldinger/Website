import type { Goal } from '../physics/world';
import type {
    Destination,
    MonkeyRequest,
    MonkeyRequestType,
} from '../ports/monkey';
import type { Outcome } from '../ports/motor';
import { fly, jump } from './airborne';
import { carry, place } from './carrying';
import { lose } from './cigarette';
import { enter } from './enter';
import { fleeing } from './fleeing';
import { hang } from './hanging';
import { journey } from './journey';
import { kick } from './kick';
import { misplace } from './misplace';
import type { Ending, Move, MoveContext, SteppedMove } from './move';
import { play } from './playing';
import { scoop } from './scoop';
import { send } from './send';
import { topple } from './topple';
import { stand, walkTo, warily } from './walking';

const doneIf = (carriedOut: boolean): Outcome =>
    carriedOut ? 'done' : 'failed';

// Kept until another request changes it, or for `ms` if told so.
const keep = (ms: number | undefined, revert: () => void): Move =>
    ms === undefined ? 'done' : { ms, revert };

// What he can do where he is in the background: the rest needs him on the road.
const ANYWHERE: ReadonlySet<MonkeyRequestType> = new Set([
    'visit',
    'face',
    'stop',
    'pose',
    'mood',
    'enter',
    'lose',
    'pickup',
    'discard',
    'relight',
]);

// What it is on the page now: his cigarette moves, and there is nothing to go for until it lies still.
const goalOf = (
    to: Exclude<Destination, { x: number }>,
    { world }: MoveContext,
): (() => Goal | undefined) => {
    if (to === 'cigarette') {
        return () => {
            const { lies } = world().quarry;
            return lies && { reach: { x: lies.x, y: lies.y } };
        };
    }
    if ('stand' in to) {
        return () => to;
    }
    const { rest, by } = to;
    return () => (rest === 'near' ? 'rest' : { rest, by });
};

// Comes back from the background, then carries out the request as from anywhere.
const onceBack = (
    request: MonkeyRequest,
    context: MoveContext,
): SteppedMove => {
    let move: Move | undefined;
    const pace = 'pace' in request ? request.pace : undefined;
    return {
        steps: (function* (): Generator<void, Ending> {
            yield* context.outing.comeBack(context, pace);
            move = moveOf(request, context);
            if (typeof move === 'object' && 'steps' in move) {
                return yield* move.steps;
            }
            // None of those that need him on the road is timed.
            return move as Ending;
        })(),
        cut: (): void => {
            if (typeof move === 'object' && 'steps' in move) {
                move.cut?.();
            }
        },
    };
};

// From a roof he goes on to where he wants to be, without coming back first.
const goesOn = (request: MonkeyRequest, { outing }: MoveContext): boolean =>
    request.type === 'go' &&
    outing.roof !== undefined &&
    !(typeof request.to === 'object' && 'x' in request.to);

export const moveFor = (request: MonkeyRequest, context: MoveContext): Move =>
    context.outing.away &&
    !ANYWHERE.has(request.type) &&
    !goesOn(request, context)
        ? onceBack(request, context)
        : moveOf(request, context);

// How each request is carried out: a new move is a module of its own and an entry here.
const moveOf = (request: MonkeyRequest, context: MoveContext): Move => {
    const { world, body, elapsed, hands, outing, stance } = context;
    // A request cut short leaves him standing where he is, not walking on, nor hanging.
    const halt = (): void => {
        body().halt();
        world().letGoOfEdge();
    };
    // What becomes of what he holds is up to how he took it.
    const settle = (): void => {
        halt();
        hands.settle();
    };
    // Until the request ends, the loose pieces are no obstacle: walking at one, he would shove it
    // about and follow it. A page measured again fails the request, and its body starts solid.
    const passThrough = (): void => {
        body().passThrough(true);
    };
    const passingThrough = (
        steps: SteppedMove['steps'],
        cut = settle,
    ): SteppedMove => {
        passThrough();
        return { steps, cut };
    };
    switch (request.type) {
        case 'face':
            stance.facing = request.direction;
            return 'done';
        case 'stop':
            // What he was doing, if anything, was cut when this came: it stopped him.
            return 'done';
        case 'pose':
            // The visitor took it from him: there is nothing to light.
            if (
                request.pose === 'light' &&
                world().cigaretteState === 'lying'
            ) {
                return 'failed';
            }
            stance.pose = request.pose;
            return keep(request.ms, () => {
                stance.pose = 'stand';
            });
        case 'play':
            return play(context, request.ms);
        case 'mood':
            stance.mood = request.mood;
            return keep(request.ms, () => {
                stance.mood = 'calm';
            });
        case 'stand':
            return { steps: stand(context) };
        case 'go': {
            const { to, pace } = request;
            // The director sends free JSON.
            if (typeof to !== 'object' || !('x' in to)) {
                return passingThrough(
                    journey(context, goalOf(to, context), {
                        hurries: pace !== undefined && pace !== 'walk',
                        holds: to === 'cigarette',
                    }),
                    halt,
                );
            }
            if (request.through === true) {
                passThrough();
            }
            const x = request.stays ? world().climb.alongFooting(to.x) : to.x;
            const walk = walkTo(context, () => ({ x }), pace, request);
            if (request.flees) {
                return { steps: fleeing(context, walk), cut: halt };
            }
            return {
                steps: request.wary
                    ? warily(context, walk, request.through)
                    : walk,
                cut: halt,
            };
        }
        case 'visit':
            return {
                steps: outing.go(context, request.place, request.pace),
                cut: halt,
            };
        case 'jump':
            return { steps: jump(context, request), cut: halt };
        case 'hang':
            return {
                steps: hang(context, request.ms),
                cut: halt,
            };
        case 'fly':
            return { steps: fly(context), cut: halt };
        case 'enter':
            enter(context, request.from);
            return 'done';
        case 'carry':
            return passingThrough(carry(context, request.piece, request.pace));
        case 'scoop':
            return passingThrough(scoop(context, request.pieces, request.pace));
        case 'kick': {
            const { pieces, path, pace } = request;
            return passingThrough(kick(context, pieces, path, pace), () => {
                halt();
                stance.pose = 'stand';
            });
        }
        case 'place':
            return passingThrough(place(context, request.piece, request.pace));
        case 'send': {
            const { pieces, path, gap, held, lean = 0 } = request;
            const may = (id: number): boolean =>
                held !== true || hands.holding(id) !== undefined;
            return {
                steps: send(pieces, {
                    gap,
                    elapsed,
                    room: () => world().flying.length < context.mostFlying,
                    over: () => !pieces.some(may),
                    release: (id) => may(id) && hands.send(id, path, { lean }),
                }),
            };
        }
        case 'misplace':
            return { steps: misplace(context, request) };
        case 'plant':
            return doneIf(
                hands.plant(request.piece, request.side === 'right' ? 1 : -1),
            );
        case 'drop':
            // It is let go overlapping his head: solid at once, it would crush or throw him.
            passThrough();
            hands.drop();
            return 'done';
        case 'topple':
            return passingThrough(topple(context, request.ms));
        case 'lose':
            return lose(context, request.cause);
        case 'pickup':
        case 'discard':
            return doneIf(world().pickUpCigarette(request.type === 'discard'));
        case 'relight':
            return doneIf(world().lightCigarette());
        default:
            // The director sends free JSON.
            return 'failed';
    }
};
