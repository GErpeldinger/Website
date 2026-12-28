import type { Context } from '../../../brain/behaviour';

// Tried this often, a piece is sent home from where it lies, with no walk to be cut short...
export const SURE_AFTER = 3;
// ... and after this many, he leaves it: something breaks every flight, the visitor most likely.
const GIVE_UP_AFTER = 6;

// How often he tried to bring each piece home since it was last there.
export class Tries {
    readonly #counts = new Map<number, number>();
    // Those of them made while the visitor had another piece in hand, which may knock this one down
    // each time. They are struck off a piece he would leave, once that hand is empty: once for each,
    // or he could go on for ever.
    readonly #hindered = new Map<number, number>();
    readonly #spared = new Set<number>();
    #held = false;

    of(id: number): number {
        return this.#counts.get(id) ?? 0;
    }

    add(ids: readonly number[]): void {
        for (const id of ids) {
            this.#counts.set(id, this.of(id) + 1);
            if (this.#held) {
                this.#hindered.set(id, (this.#hindered.get(id) ?? 0) + 1);
            }
        }
    }

    // A piece that is nowhere else is home: broken again, it starts afresh. While the visitor has
    // one in hand, it could be any of them.
    forgetHome({
        loosePieces = [],
        turnedPieces = [],
        flyingPieces = [],
        carrying = [],
        pieceHeld,
    }: Context): void {
        this.#held = pieceHeld === true;
        if (this.#held) {
            return;
        }
        const out = new Set([
            ...[...loosePieces, ...turnedPieces].map(({ id }) => id),
            ...flyingPieces,
            ...carrying,
        ]);
        for (const id of this.#counts.keys()) {
            if (!out.has(id)) {
                this.#counts.delete(id);
                this.#hindered.delete(id);
            }
        }
        this.#spare();
    }

    #spare(): void {
        for (const [id, tries] of this.#hindered) {
            if (this.of(id) >= GIVE_UP_AFTER && !this.#spared.has(id)) {
                this.#spared.add(id);
                this.#counts.set(id, this.of(id) - tries);
            }
        }
    }

    // The pieces he tried least often, without the ones he gave up on.
    least<Piece extends { readonly id: number }>(
        pieces: readonly Piece[],
    ): readonly Piece[] {
        const fewest = Math.min(...pieces.map(({ id }) => this.of(id)));
        return fewest < GIVE_UP_AFTER
            ? pieces.filter(({ id }) => this.of(id) === fewest)
            : [];
    }
}
