import type { ShowNumber } from '../../../../../../assets/game/activities/monkey/rebuild/show_number';
import type { Context } from '../../../../../../assets/game/brain/behaviour';
import type {
    MonkeyRequest,
    MonkeyRequestType,
} from '../../../../../../assets/game/ports/monkey';
import type { LoosePiece } from '../../../../../../assets/game/ports/monkey_pieces';
import type { Outcome } from '../../../../../../assets/game/ports/motor';
import { knowing, xOf } from '../acting';

type World = Context & { loosePieces: readonly LoosePiece[] };

interface Playing {
    // These requests fail, and change nothing. So does any about no piece.
    failing?: readonly MonkeyRequestType[];
    // The pieces as they lie once his stack came down.
    fallen?: readonly LoosePiece[];
    // The visitor takes these while he strikes a pose.
    caught?: readonly number[];
    // The visitor switches gravity off meanwhile.
    weightless?: MonkeyRequestType;
    monkeyScale?: number;
}

// The world once he has done what he was asked: the pieces go from the floor to his hands, and from
// there into the air or back to the floor.
const after = (
    world: World,
    request: MonkeyRequest,
    { fallen, caught }: Required<Pick<Playing, 'fallen' | 'caught'>>,
): World => {
    const { loosePieces, carrying = [], monkeyX = 0 } = world;
    switch (request.type) {
        case 'go':
            return { ...world, monkeyX: xOf(request) };
        case 'scoop':
            return {
                ...world,
                // He ends where the last one lay.
                monkeyX:
                    loosePieces.find(({ id }) => id === request.pieces.at(-1))
                        ?.x ?? monkeyX,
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
                loosePieces: loosePieces.filter(
                    ({ id }) => !request.pieces.includes(id),
                ),
            };
        case 'pose':
            return {
                ...world,
                loosePieces: loosePieces.filter(
                    ({ id }) => !caught.includes(id),
                ),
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
    {
        failing = [],
        fallen = pieces,
        caught = [],
        weightless,
        monkeyScale,
    }: Playing = {},
): unknown[] | undefined => {
    let world: World = {
        ...knowing({ monkeyX: 400, grounded: true, zeroGravity: false }),
        ...(monkeyScale !== undefined && { monkeyScale }),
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
            world = after(world, request, { fallen, caught });
        }
        if (request.type === weightless) {
            world = { ...world, zeroGravity: true };
        }
        step = steps.next(outcome);
    }
    return [...log, step.value];
};
