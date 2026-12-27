import type { Act, Context, Step } from '../../../brain/behaviour';
import type { MonkeyRequest } from '../../../ports/monkey';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import type { Outcome } from '../../../ports/motor';

export type Steps<Result> = Generator<Step<MonkeyRequest>, Result, Outcome>;

// What a number would do now: the pieces it is about to try, how well the moment suits it (0 to 1),
// and the number itself, which gives back how many pieces are home, or on their way.
export interface Offer {
    readonly pieces: readonly LoosePiece[];
    readonly fit: number;
    run(act: Act): Steps<number>;
}

// A set piece of the rebuild: undefined when it can do nothing with these pieces.
export type ShowNumber = (
    pieces: readonly LoosePiece[],
    context: Context,
) => Offer | undefined;
