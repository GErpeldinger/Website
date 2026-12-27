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

// A piece this far under him, in px, is out of reach: he is in the air. One that lies higher is not:
// he pulls it down, as he does to carry it.
const REACH_DOWN = 60;

export interface Passing {
    // How far from a piece he passes it, across: more than the 10 px within which he arrives.
    near: (piece: PieceInfo) => number;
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
    { near, passing, ready = (): boolean => true }: Passing,
): Generator<void> {
    const { world, body } = context;
    const carriedOff = (): boolean => world().monkeyHeld || body().tumbling;
    for (const id of pieces) {
        const reached = (): PieceInfo | undefined => {
            const piece = looseNow(world(), id);
            const { x, y } = body().position;
            return piece &&
                Math.abs(piece.position.x - x) <= near(piece) &&
                piece.position.y - y <= REACH_DOWN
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
            const arrived = !thrown && walk.next().done === true;
            if (free && arrived) {
                break;
            }
            yield;
        }
    }
    body().halt();
}
