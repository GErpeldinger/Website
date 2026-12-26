import { wait, type Act, type Step } from '../../../brain/behaviour';
import type { MonkeyRequest, Pace } from '../../../ports/monkey';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import type { Outcome } from '../../../ports/motor';

// What he does after putting piece number `placed` (from 1) home: say a line, and/or rest.
export interface Pause {
    line?: string;
    ms?: number;
}

export interface Tidying {
    pace: Pace;
    pause: (placed: number) => Pause | undefined;
    // What he says once every piece is home.
    done: string;
}

// A piece he failed to carry or place this many times is left where it is.
const MAX_STRIKES = 3;
// The visitor holds the last piece: he waits this long for it, looking again this often.
const PATIENCE_MS = 6000;
const LOOK_MS = 100;

const nearest = (
    pieces: readonly LoosePiece[],
    x: number,
): LoosePiece | undefined =>
    pieces.reduce<LoosePiece | undefined>(
        (best, piece) =>
            best === undefined || Math.abs(piece.x - x) < Math.abs(best.x - x)
                ? piece
                : best,
        undefined,
    );

// Carries the broken pieces home, the nearest first, until none is left, then says so. A piece in
// his hands (a carry cut short) goes first, one he failed at goes last, and all are read again each
// time. It always ends: strikes are capped, and so is the wait for a piece in the visitor's hand.
export function* tidy(
    act: Act,
    { pace, pause, done }: Tidying,
): Generator<Step<MonkeyRequest>, void, Outcome> {
    const strikes = new Map<number, number>();
    const strikesOf = (id: number): number => strikes.get(id) ?? 0;
    const strike = (id: number): void => {
        strikes.set(id, strikesOf(id) + 1);
    };
    // The pieces he failed at least often.
    const remaining = (): readonly LoosePiece[] => {
        const pieces = act.context().loosePieces ?? [];
        const least = Math.min(...pieces.map(({ id }) => strikesOf(id)));
        return least < MAX_STRIKES
            ? pieces.filter(({ id }) => strikesOf(id) === least)
            : [];
    };
    let placed = 0;
    let waited = 0;
    for (;;) {
        const { carrying, monkeyX = 0, pieceHeld } = act.context();
        let id = carrying;
        if (id === undefined) {
            const piece = nearest(remaining(), monkeyX);
            if (piece === undefined) {
                if (pieceHeld === true && waited < PATIENCE_MS) {
                    yield wait(LOOK_MS);
                    waited += LOOK_MS;
                    continue;
                }
                act.say(pieceHeld === true ? 'oneMissing' : done, undefined, {
                    force: true,
                });
                return;
            }
            waited = 0;
            id = piece.id;
            if ((yield { type: 'carry', piece: id, pace }) === 'failed') {
                strike(id);
                continue;
            }
        }
        if ((yield { type: 'place', piece: id, pace }) === 'failed') {
            strike(id);
            // Still in his hands: let it fall rather than walk about with it.
            yield { type: 'drop' };
            continue;
        }
        placed++;
        if (remaining().length === 0) {
            continue;
        }
        const { line, ms } = pause(placed) ?? {};
        if (line !== undefined) {
            act.say(line);
        }
        if (ms !== undefined) {
            yield wait(ms);
        }
    }
}
