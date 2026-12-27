import { wait, type Act, type Context } from '../../../brain/behaviour';
import { unlessCut } from '../../../brain/cut_short';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import { deal } from './armful';
import { deliver } from './bring';
import { haul, haulOf } from './haul';
import { away, nearest } from './near';
import repertoire from './repertoire.json';
import type { Steps } from './show_number';
import { throwHome } from './throw';
import { Tries } from './tries';

const { speed, windup, gap, tries: most } = repertoire.rush;

// How often he looks for the ground under his feet before a stomp, and how many times at most.
const LOOK_MS = 50;
const LOOKS = 40;

// Those that leave from where they lie: the light ones, and everything where nothing weighs.
const ready = ({ loosePieces = [], zeroGravity }: Context): LoosePiece[] =>
    loosePieces.filter(({ light }) => light || zeroGravity === true);

// Everything left goes home as fast as he can: one stomp for the letters, a throw for each of the
// others, and the board. He tries each twice at most, then leaves the rest, the flights and the last
// word to the rebuild this interrupts, so it always ends.
export function* rushHome(act: Act): Steps<void> {
    const tries = new Tries();
    const left = (pieces: readonly LoosePiece[]): readonly LoosePiece[] =>
        pieces.filter(({ id }) => tries.of(id) < most);
    const add = (pieces: readonly LoosePiece[]): void => {
        tries.add(pieces.map(({ id }) => id));
    };

    function* volley(pieces: readonly LoosePiece[]): Steps<void> {
        add(pieces);
        // Pressed as he tosses a piece up: the jump would fail in the air.
        for (let looks = 0; looks < LOOKS; looks++) {
            const { grounded, zeroGravity } = act.context();
            if (grounded !== false || zeroGravity === true) {
                break;
            }
            yield wait(LOOK_MS);
        }
        const floats = act.context().zeroGravity === true;
        const opened = yield floats
            ? { type: 'pose', pose: 'flick', ms: windup }
            : { type: 'jump', vx: 0, vy: -speed };
        if (opened === 'failed') {
            return;
        }
        const context = act.context();
        yield {
            type: 'send',
            pieces: ready(context)
                .toSorted((a, b) => away(a, context) - away(b, context))
                .map(({ id }) => id),
            path: floats ? 'straight' : 'arc',
            gap,
        };
    }

    function* fling(piece: LoosePiece): Steps<void> {
        add([piece]);
        const held = yield { type: 'carry', piece: piece.id, pace: 'run' };
        if (
            held === 'done' &&
            (yield* throwHome(piece, 'arc', act.context())) === 'failed'
        ) {
            yield { type: 'drop' };
        }
    }

    function* heave(board: LoosePiece): Steps<void> {
        add([board]);
        // As if it lay under its home, for him not to drag it, and as if it were alone, for the short form.
        const held = yield* haul(act, { ...board, x: board.homeX }, 1);
        if (held === 'done') {
            yield* deliver(act, board.id, 'run');
        }
    }

    // One number; true once there is nothing left to try.
    function* turn(): Steps<boolean> {
        const context = act.context();
        const { loosePieces = [], carrying = [] } = context;
        tries.forgetHome(context);
        const boards = haulOf(context);
        const light = left(ready(context));
        const near = nearest(
            left(loosePieces.filter((piece) => !boards.includes(piece))),
            context,
        );
        const [board] = left(boards);
        const top = carrying.at(-1);
        if (carrying.length > 1) {
            yield* deal(act);
        } else if (top !== undefined) {
            yield* deliver(act, top, 'run');
        } else if (light.length > 0) {
            yield* volley(light);
        } else if (near) {
            yield* fling(near);
        } else if (board) {
            yield* heave(board);
        } else {
            return true;
        }
        return false;
    }

    let over: boolean | undefined;
    do {
        over = yield* unlessCut(turn());
    } while (over !== true);
}
