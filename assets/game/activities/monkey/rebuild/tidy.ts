import {
    wait,
    type Act,
    type Context,
    type Step,
} from '../../../brain/behaviour';
import type { MonkeyRequest, Pace } from '../../../ports/monkey';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import type { Outcome } from '../../../ports/motor';
import { hiding } from './aside';
import { deservesFinale, finaleFor, forgotten } from './finale';
import { flick } from './flick';
import { piecesOut } from './state';
import { crowd, stomp } from './stomp';
import { flightHome, throwHome } from './throw';
import { SURE_AFTER, Tries } from './tries';

// What he does after bringing piece number `placed` (from 1) home: say a line, and/or rest.
export interface Pause {
    line?: string;
    ms?: number;
}

export interface Tidying {
    pace: Pace;
    // Stomps and throws, where motion is welcome, rather than carrying each piece all the way.
    showy?: boolean;
    pause: (placed: number) => Pause | undefined;
    // What he says once every piece is home, unless he makes a finale of it.
    done: string;
}

type Steps<Result> = Generator<Step<MonkeyRequest>, Result, Outcome>;

// The visitor holds the last piece: he waits this long for it, looking again this often.
const PATIENCE_MS = 6000;
const LOOK_MS = 100;
// Between two pieces sent from where they lie.
const GAP_MS = 60;

const nearest = (
    [first, ...others]: readonly [LoosePiece, ...LoosePiece[]],
    x: number,
): LoosePiece =>
    others.reduce(
        (best, piece) =>
            Math.abs(piece.x - x) < Math.abs(best.x - x) ? piece : best,
        first,
    );

// Brings the broken pieces home until none is left, then says so, or leaves it to `monkey/finale`. A piece in his hands (a carry cut
// short) goes first, one he failed at goes last, and all are read again each time. It always ends:
// the tries at a piece are capped, a flight lands, and so is the wait for one in the visitor's hand.
export function* tidy(
    whole: Act,
    { pace, showy = false, pause, done }: Tidying,
): Steps<void> {
    const tries = new Tries();
    const finale = showy ? finaleFor(whole.context()) : undefined;
    // The most pieces that were out at once: the size of the job.
    let size = 0;
    // Which of the pieces he brought home was the letter he flicked, if any.
    let flicked = -1;
    // The numbers do not see what is left for the end.
    const act = hiding(whole, (context) =>
        deservesFinale(size) ? forgotten(finale, context) : [],
    );
    const showing = ({ reducedMotion }: Context): boolean =>
        showy && reducedMotion === false;

    // Each of these gives back how many pieces are home, or on their way.
    function* deliver(id: number, piece?: LoosePiece): Steps<number> {
        const context = act.context();
        const path =
            piece && showing(context) ? flightHome(piece, context) : undefined;
        const outcome =
            piece && path
                ? yield* throwHome(piece, path, context)
                : yield { type: 'place', piece: id, pace };
        if (outcome === 'failed') {
            // Still in his hands: let it fall rather than walk about with it.
            yield { type: 'drop' };
            return 0;
        }
        return 1;
    }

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
        const around = showing(context) ? crowd(pieces, context) : [];
        if (around.length > 0) {
            tries.add(around.map(({ id }) => id));
            return yield* stomp(act);
        }
        const piece = nearest(pieces, context.monkeyX ?? 0);
        tries.add([piece.id]);
        return (yield { type: 'carry', piece: piece.id, pace }) === 'failed'
            ? 0
            : yield* deliver(piece.id, piece);
    }

    function* bringLast(piece: LoosePiece, context: Context): Steps<number> {
        if (tries.of(piece.id) >= SURE_AFTER) {
            return yield* sendOff([piece.id], context);
        }
        tries.add([piece.id]);
        if ((yield* flick(whole, piece)) === 'failed') {
            return 0;
        }
        flicked = placed + 1;
        return 1;
    }

    let placed = 0;
    let waited = 0;
    for (;;) {
        const all = whole.context();
        size = Math.max(size, piecesOut(all));
        const context = act.context();
        const {
            loosePieces = [],
            flyingPieces = [],
            carrying,
            pieceHeld,
        } = context;
        tries.forgetHome(all);
        const [first, ...others] = tries.least(loosePieces);
        const [last] = tries.least(all.loosePieces ?? []);
        const bring =
            carrying !== undefined
                ? deliver(carrying)
                : first
                  ? fetch([first, ...others], context)
                  : last && bringLast(last, context);
        let brought: number;
        if (bring) {
            waited = 0;
            brought = yield* bring;
        } else if (flyingPieces.length > 0) {
            yield wait(LOOK_MS);
            continue;
        } else if (pieceHeld === true && waited < PATIENCE_MS) {
            yield wait(LOOK_MS);
            waited += LOOK_MS;
            continue;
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
                return;
            }
            act.say(missing ? 'oneMissing' : done, undefined, { force: true });
            return;
        }
        let rest: Pause | undefined;
        for (let n = 1; n <= brought; n++) {
            rest = pause(++placed) ?? rest;
        }
        if (tries.least(act.context().loosePieces ?? []).length === 0) {
            continue;
        }
        if (rest?.line !== undefined) {
            act.say(rest.line);
        }
        if (rest?.ms !== undefined) {
            yield wait(rest.ms);
        }
    }
}
