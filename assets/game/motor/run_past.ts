import type { PhysicsWorld, PieceInfo } from '../physics/world';
import type { Pace } from '../ports/monkey';
import type { MoveContext } from './move';
import { walkTo } from './walking';

// He passes a piece once he is this near, across: before he would arrive at it, and stop.
const NEAR = 30;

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

// Goes past loose pieces one after the other, without stopping at any: `passing` is told each as he
// gets to it. One that is gone, or that he cannot get to, is left out. Held or thrown he passes
// none, and goes on once he is on his feet; where nothing weighs he never is, and the run ends.
export function* runPast(
    context: MoveContext,
    pieces: readonly number[],
    pace: Pace | undefined,
    passing: (id: number) => void,
): Generator<void> {
    const { world, body } = context;
    const carriedOff = (): boolean => world().monkeyHeld || body().tumbling;
    for (const id of pieces) {
        const at = (): PieceInfo['position'] | undefined =>
            looseNow(world(), id)?.position;
        const isNear = (): boolean => {
            const piece = at();
            const { x, y } = body().position;
            return (
                piece !== undefined &&
                !carriedOff() &&
                Math.abs(piece.x - x) <= NEAR &&
                piece.y - y <= REACH_DOWN
            );
        };
        const walk = walkTo(context, at, pace);
        for (;;) {
            if (world().zeroGravity) {
                body().halt();
                return;
            }
            if (isNear()) {
                passing(id);
                break;
            }
            if (!carriedOff() && walk.next().done === true) {
                break;
            }
            yield;
        }
    }
    body().halt();
}
