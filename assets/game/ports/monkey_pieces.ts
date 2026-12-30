// A broken piece the monkey could carry home: its id, and where it lies, in page pixels.
export interface LoosePiece {
    readonly id: number;
    readonly x: number;
    // Where it belongs.
    readonly homeX: number;
    // One of a word of the page. Their ids go up in reading order.
    readonly letter: boolean;
    // Of the owner's name: one of its letters, or half of an i, which is no letter.
    readonly ofName: boolean;
    // He can throw it.
    readonly light: boolean;
    readonly heavy: boolean;
    // How big it is, in square px.
    readonly area: number;
    // It rolls.
    readonly round: boolean;
    // It lies on the floor, not on other pieces: he can kick it.
    readonly onFloor: boolean;
    // It lies still: it is not falling or tumbling.
    readonly calm: boolean;
}

// A piece at home, but badly put: crooked, or upside down.
export type TurnedPiece = Pick<LoosePiece, 'id' | 'homeX'>;

export interface MonkeyPieces {
    readonly loosePieces: readonly LoosePiece[];
    // They are not among the loose ones.
    readonly turnedPieces: readonly TurnedPiece[];
    // Those he touches on the side of his cigarette, while it lies on the page.
    readonly inHisWay: readonly number[];
    // The ones flying home by themselves: they are not among the loose ones.
    readonly flyingPieces: readonly number[];
    // The visitor has one in hand: it is not among the loose ones.
    readonly pieceHeld: boolean;
    // The pieces in his hands, the bottom one first: a move cut short leaves them there.
    readonly carrying: readonly number[];
}

declare module '../brain/behaviour' {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- adds the fields above
    interface ContextFields extends MonkeyPieces {}
}
