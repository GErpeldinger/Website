import type { ContextSource } from '../brain/behaviour';

// A broken piece the monkey could carry home: its id, and where it lies, in page pixels.
export interface LoosePiece {
    readonly id: number;
    readonly x: number;
    // Where it belongs.
    readonly homeX: number;
    // A letter, say: he can throw it.
    readonly light: boolean;
    readonly heavy: boolean;
    // How big it is, in square px.
    readonly area: number;
}

declare module '../brain/behaviour' {
    interface ContextFields {
        readonly loosePieces: readonly LoosePiece[];
        // The ones flying home by themselves: they are not among the loose ones.
        readonly flyingPieces: readonly number[];
        // The visitor has one in hand: it is not among the loose ones.
        readonly pieceHeld: boolean;
        // The piece in his hands: a carry cut short leaves it there.
        readonly carrying: number;
    }
}

export interface MonkeyPieces {
    loose: readonly LoosePiece[];
    flying: readonly number[];
    held: boolean;
    carrying: number | undefined;
}

// A context source reading the broken pieces when the Brain decides, not when the game starts.
export const monkeyPieces =
    (read: () => MonkeyPieces): ContextSource =>
    () => {
        const { loose, flying, held, carrying } = read();
        return {
            loosePieces: loose,
            flyingPieces: flying,
            pieceHeld: held,
            ...(carrying === undefined ? {} : { carrying }),
        };
    };
