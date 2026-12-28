import type { MonkeyRequest } from '../ports/monkey';
import type { Outcome } from '../ports/motor';
import { fly, jump } from './airborne';
import { carry, place } from './carrying';
import { lose } from './cigarette';
import { enter } from './enter';
import { drag, strain } from './hauling';
import { kick } from './kick';
import { misplace } from './misplace';
import type { Move, MoveContext, SteppedMove } from './move';
import { scoop } from './scoop';
import { send } from './send';
import { topple } from './topple';
import { stand, walkTo, warily } from './walking';

const doneIf = (carriedOut: boolean): Outcome =>
    carriedOut ? 'done' : 'failed';

// Kept until another request changes it, or for `ms` if told so.
const keep = (ms: number | undefined, revert: () => void): Move =>
    ms === undefined ? 'done' : { ms, revert };

// How each request is carried out: a new move is a module of its own and an entry here.
export const moveFor = (request: MonkeyRequest, context: MoveContext): Move => {
    const { world, body, elapsed, hands, stance } = context;
    // A request cut short leaves him standing where he is, not walking on.
    const halt = (): void => {
        body().halt();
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
            stance.pose = request.pose;
            return keep(request.ms, () => {
                stance.pose = 'stand';
            });
        case 'mood':
            stance.mood = request.mood;
            return keep(request.ms, () => {
                stance.mood = 'calm';
            });
        case 'stand':
            return { steps: stand(context) };
        case 'walk': {
            if (request.through === true) {
                passThrough();
            }
            const walk = walkTo(
                context,
                () => ({ x: request.x }),
                request.pace,
            );
            return {
                steps: request.wary ? warily(context, walk) : walk,
                cut: halt,
            };
        }
        case 'jump':
            return { steps: jump(context, request), cut: halt };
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
        case 'strain':
            return passingThrough(strain(context, request.piece, request));
        case 'drag':
            return passingThrough(drag(context, request.piece, request.pace));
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
