import { wait, type Act, type Context } from '../../../brain/behaviour';
import { unlessCut } from '../../../brain/cut_short';
import type { Pace } from '../../../ports/monkey';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import { deal } from './armful';
import { hiding } from './aside';
import { bring, deliver } from './bring';
import { askForIt, LOOK_MS, PATIENCE_MS } from './ask';
import { deservesFinale, finaleFor, forgotten } from './finale';
import { flick } from './flick';
import { deservesStruggle, haul, haulOf } from './haul';
import { nearest } from './near';
import type { Programme } from './programme';
import { RunningOrder } from './running_order';
import type { Steps } from './show_number';
import { piecesOut } from './state';
import { SURE_AFTER, Tries } from './tries';

// What he does after bringing piece number `placed` (from 1) home: say a line, and/or rest.
export interface Pause {
    line?: string;
    ms?: number;
}

export interface Tidying {
    pace: Pace;
    // Plays the numbers of a show, where motion is welcome, rather than carrying each piece home, then
    // the board and the finale.
    programme?: Programme;
    pause: (placed: number) => Pause | undefined;
    // How many pieces were away when he set to work, if some may have gone home since.
    size?: number;
    // What he says once every piece is home, unless he makes a finale of it.
    done: string;
}

// Between two pieces sent from where they lie.
const GAP_MS = 60;

// Brings the broken pieces home until none is left, then says so, or leaves it to `monkey/finale`. A
// piece in his hands (a carry cut short) goes first, one he failed at goes last, and all are read
// again each time. It always ends: tries, flights and the wait for the visitor's hand are capped.
export function* tidy(
    whole: Act,
    { pace, programme, pause, done, size: before = 0 }: Tidying,
): Steps<void> {
    const tries = new Tries();
    const order = programme && new RunningOrder(programme);
    const finale = programme && finaleFor(whole.context());
    // The most pieces that were out at once: the size of the job.
    let size = before;
    // Which of the pieces he brought home was the letter he flicked, if any.
    let flicked = -1;
    // The numbers do not see what is left for the end.
    const act = hiding(whole, (context) => [
        ...(programme ? haulOf(context) : []),
        ...(deservesFinale(size) ? forgotten(finale, context) : []),
    ]);
    // Of a rebuild that has a programme; the others have no order, and leave nothing for the end.
    const showing = ({ reducedMotion }: Context): boolean =>
        reducedMotion === false;

    // Each of these gives back how many pieces are home, or on their way.
    function* sendOff(
        pieces: readonly number[],
        { reducedMotion, zeroGravity }: Context,
    ): Steps<number> {
        tries.add(pieces);
        const outcome = yield {
            type: 'send',
            pieces,
            path:
                reducedMotion === false && zeroGravity !== true
                    ? 'arc'
                    : 'straight',
            gap: GAP_MS,
        };
        return outcome === 'done' ? pieces.length : 0;
    }

    function* fetch(
        pieces: readonly [LoosePiece, ...LoosePiece[]],
        context: Context,
    ): Steps<number> {
        if (tries.of(pieces[0].id) >= SURE_AFTER) {
            return yield* sendOff(
                pieces.map(({ id }) => id),
                context,
            );
        }
        const number = showing(context)
            ? order?.next(pieces, context)
            : undefined;
        if (number) {
            tries.add(number.pieces.map(({ id }) => id));
            return yield* number.run(act);
        }
        const piece = nearest(pieces, context) ?? pieces[0];
        tries.add([piece.id]);
        return yield* bring(act, piece, pace, false);
    }

    // The board, then the forgotten letter.
    function* bringLast(piece: LoosePiece, context: Context): Steps<number> {
        if (tries.of(piece.id) >= SURE_AFTER) {
            return yield* sendOff([piece.id], context);
        }
        const again = tries.of(piece.id) > 0;
        tries.add([piece.id]);
        if (!piece.light) {
            const held =
                showing(context) && deservesStruggle(size) && !again
                    ? yield* haul(whole, piece, size)
                    : yield { type: 'carry', piece: piece.id, pace };
            return held === 'failed' ? 0 : yield* deliver(act, piece.id, pace);
        }
        if ((yield* flick(whole, piece)) === 'failed') {
            return 0;
        }
        flicked = placed + 1;
        return 1;
    }

    let placed = 0;
    let waited = 0;
    // One number, or one look at what is still in the air or held; true once there is nothing left to do.
    function* turn(): Steps<boolean> {
        const all = whole.context();
        size = Math.max(size, piecesOut(all));
        const context = act.context();
        const {
            loosePieces = [],
            flyingPieces = [],
            carrying = [],
            pieceHeld,
        } = context;
        tries.forgetHome(all);
        const [first, ...others] = tries.least(loosePieces);
        const [last] = [
            ...tries.least(haulOf(all)),
            ...tries.least(all.loosePieces ?? []),
        ];
        const top = carrying.at(-1);
        const bring =
            top !== undefined
                ? order && carrying.length > 1 && showing(context)
                    ? deal(act)
                    : deliver(act, top, pace)
                : first
                  ? fetch([first, ...others], context)
                  : last && bringLast(last, context);
        let brought: number;
        if (bring) {
            waited = 0;
            brought = yield* bring;
        } else if (flyingPieces.length > 0) {
            yield wait(LOOK_MS);
            return false;
        } else if (pieceHeld === true && waited < PATIENCE_MS) {
            yield* askForIt(whole, waited);
            waited += LOOK_MS;
            return false;
        } else {
            const missing = piecesOut(all) > 0;
            if (!missing && finale && deservesFinale(size)) {
                act.emit('rebuild.finished', {
                    // Unless the letter came last, he frames the page.
                    finale:
                        finale === 'letter' && flicked !== placed
                            ? 'frame'
                            : finale,
                });
                return true;
            }
            act.say(missing ? 'oneMissing' : done, undefined, { force: true });
            return true;
        }
        let rest: Pause | undefined;
        for (let n = 1; n <= brought; n++) {
            rest = pause(++placed) ?? rest;
        }
        if (tries.least(act.context().loosePieces ?? []).length === 0) {
            return false;
        }
        if (rest?.line !== undefined) {
            act.say(rest.line);
        }
        if (rest?.ms !== undefined) {
            yield wait(rest.ms);
        }
        return false;
    }

    // A number that a bomb cut short is not played again: it may have broken more, so he chooses.
    let over: boolean | undefined;
    do {
        over = yield* unlessCut(turn());
    } while (over !== true);
}
