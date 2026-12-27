import type { ShowNumber } from '../../../../../../assets/game/activities/monkey/rebuild/show_number';
import type { Context } from '../../../../../../assets/game/brain/behaviour';
import type {
    MonkeyRequest,
    MonkeyRequestType,
} from '../../../../../../assets/game/ports/monkey';
import type { LoosePiece } from '../../../../../../assets/game/ports/monkey_pieces';
import type { Outcome } from '../../../../../../assets/game/ports/motor';

type World = Context & { loosePieces: readonly LoosePiece[] };

interface Playing {
    monkeyX?: number;
    // These requests fail, and change nothing. So does any about no piece.
    failing?: readonly MonkeyRequestType[];
    // The pieces as they lie once his stack came down.
    fallen?: readonly LoosePiece[];
    // The visitor switches gravity off meanwhile.
    weightless?: MonkeyRequestType;
}

// The world once he has done what he was asked: the pieces go from the floor to his hands, and from
// there into the air or back to the floor.
const after = (
    world: World,
    request: MonkeyRequest,
    fallen: readonly LoosePiece[],
): World => {
    const { loosePieces, carrying = [] } = world;
    switch (request.type) {
        case 'walk':
            return { ...world, monkeyX: request.x };
        case 'scoop':
            return {
                ...world,
                carrying: request.pieces,
                loosePieces: loosePieces.filter(
                    ({ id }) => !request.pieces.includes(id),
                ),
            };
        case 'send':
        case 'misplace':
            return {
                ...world,
                carrying: carrying.filter((id) => !request.pieces.includes(id)),
            };
        case 'topple':
        case 'drop':
            return {
                ...world,
                carrying: [],
                loosePieces: [...loosePieces, ...fallen],
            };
        default:
            return world;
    }
};

// Plays a number on these pieces, all that is loose: what he is asked and what he says (a string), in
// order, then what the number gives back. Undefined when it does not suit them.
export const playing = (
    number: ShowNumber,
    pieces: readonly LoosePiece[],
    { monkeyX = 400, failing = [], fallen = pieces, weightless }: Playing = {},
): unknown[] | undefined => {
    let world: World = {
        actor: 'monkey',
        now: 0,
        monkeyX,
        zeroGravity: false,
        loosePieces: pieces,
    };
    const log: unknown[] = [];
    const steps = number(pieces, world)?.run({
        say: (key, _values, options) => {
            log.push(options?.force === true ? `${key}!` : key);
            return true;
        },
        emit: () => undefined,
        context: () => world,
    });
    if (!steps) {
        return undefined;
    }
    let step = steps.next('done');
    while (step.done !== true) {
        const request = step.value as MonkeyRequest;
        log.push(request);
        const outcome: Outcome =
            failing.includes(request.type) ||
            ('pieces' in request && request.pieces.length === 0)
                ? 'failed'
                : 'done';
        if (outcome === 'done') {
            world = after(world, request, fallen);
        }
        if (request.type === weightless) {
            world = { ...world, zeroGravity: true };
        }
        step = steps.next(outcome);
    }
    return [...log, step.value];
};
