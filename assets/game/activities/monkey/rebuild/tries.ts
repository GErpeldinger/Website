import type { Context } from '../../../brain/behaviour';
import type { LoosePiece } from '../../../ports/monkey_pieces';

// Tried this often, a piece is sent home from where it lies, with no walk to be cut short...
export const SURE_AFTER = 3;
// ... and after this many, he leaves it: something breaks every flight, the visitor most likely.
const GIVE_UP_AFTER = 6;

// How often he tried to bring each piece home since it was last there.
export class Tries {
    readonly #counts = new Map<number, number>();

    of(id: number): number {
        return this.#counts.get(id) ?? 0;
    }

    add(ids: readonly number[]): void {
        for (const id of ids) {
            this.#counts.set(id, this.of(id) + 1);
        }
    }

    // A piece that is nowhere else is home: broken again, it starts afresh. While the visitor has
    // one in hand, it could be any of them.
    forgetHome({
        loosePieces = [],
        flyingPieces = [],
        carrying = [],
        pieceHeld,
    }: Context): void {
        if (pieceHeld === true) {
            return;
        }
        const out = new Set([
            ...loosePieces.map(({ id }) => id),
            ...flyingPieces,
            ...carrying,
        ]);
        for (const id of this.#counts.keys()) {
            if (!out.has(id)) {
                this.#counts.delete(id);
            }
        }
    }

    // The pieces he tried least often, without the ones he gave up on.
    least(pieces: readonly LoosePiece[]): readonly LoosePiece[] {
        const fewest = Math.min(...pieces.map(({ id }) => this.of(id)));
        return fewest < GIVE_UP_AFTER
            ? pieces.filter(({ id }) => this.of(id) === fewest)
            : [];
    }
}
