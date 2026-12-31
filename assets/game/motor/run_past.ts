import type { PhysicsWorld, PieceInfo } from '../physics/world';
import type { Pace } from '../ports/monkey';
import type { MoveContext } from './move';
import { walkTo } from './walking';

// A piece he can go for: undefined when it is home, in someone's hands, or on its way.
export const looseNow = (
    world: PhysicsWorld,
    id: number,
): PieceInfo | undefined => {
    const piece = world.piece(id);
    return piece && !piece.pinned && !piece.taken && !piece.held
        ? piece
        : undefined;
};

// A piece this far under him, in his own px, is out of reach: he is in the air. One that lies higher is not:
// he pulls it down, as he does to carry it.
const REACH_DOWN = 60;

export interface Passing {
    // How far from a piece he passes it, across, on the page: more than what he arrives within.
    near: (piece: PieceInfo) => number;
    // Told the one he goes for, at each frame.
    going?: (id: number, piece: PieceInfo) => void;
    // Told each as he passes it.
    passing: (id: number, piece: PieceInfo) => void;
    // False while his hands or his legs are busy: he goes on as far as the piece, and waits there.
    ready?: () => boolean;
}

// Goes past loose pieces without stopping, leaving out one that is gone or that he cannot get to.
// Held or thrown he passes none: he goes on once he is on his feet. Where nothing
// weighs he never is again: the run ends there.
export function* runPast(
    context: MoveContext,
    pieces: readonly number[],
    pace: Pace | undefined,
    { near, going, passing, ready = (): boolean => true }: Passing,
): Generator<void> {
    const { world, body } = context;
    const carriedOff = (): boolean => world().monkeyHeld || body().tumbling;
    for (const id of pieces) {
        const reached = (): PieceInfo | undefined => {
            const piece = looseNow(world(), id);
            const { position, scale } = body();
            return piece &&
                Math.abs(piece.position.x - position.x) <= near(piece) &&
                piece.position.y - position.y <= REACH_DOWN * scale
                ? piece
                : undefined;
        };
        const walk = walkTo(
            context,
            () => looseNow(world(), id)?.position,
            pace,
        );
        for (;;) {
            if (world().zeroGravity) {
                body().halt();
                return;
            }
            const thrown = carriedOff();
            const free = !thrown && ready();
            const piece = reached();
            if (free && piece) {
                passing(id, piece);
                break;
            }
            const next = looseNow(world(), id);
            if (next) {
                going?.(id, next);
            }
            const arrived = !thrown && walk.next().done === true;
            if (free && arrived) {
                break;
            }
            yield;
        }
    }
    body().halt();
}
