import type { Context } from '../../../brain/behaviour';
import type { Surprise } from '../../../events/game_events';
import { crooked } from './crooked';
import { finaleFor, forgotten } from './finale';
import type { ShowNumber } from './show_number';
import { topple } from './topple';
import { typo } from './typo';
import { whistle } from './whistle';

interface Surprising {
    readonly number: ShowNumber;
    // An armful that goes wrong, once half of the job is done. The others come as soon as they fit.
    readonly isMishap: boolean;
}

// What only happens now and then: a new one is a module, an entry here and its slots in the
// repertoire.
export const surprises: Record<Surprise, Surprising> = {
    typo: { number: typo, isMishap: true },
    crooked: { number: crooked, isMishap: true },
    topple: { number: topple, isMishap: true },
    whistle: { number: whistle, isMishap: false },
};

// What he may say of them, for a behaviour to declare.
export const SURPRISE_LINES: readonly string[] = Object.keys(surprises);

// The show starts with it. It has its own line, which would take the place of an opening one before
// anyone could read it.
export const isOpening = (
    surprise: Surprise | undefined,
    context: Context,
): boolean => {
    if (!surprise || context.reducedMotion !== false) {
        return false;
    }
    const { number, isMishap } = surprises[surprise];
    // The show does not see the letter left for the end either.
    const last = forgotten(finaleFor(context), context);
    const pieces = (context.loosePieces ?? []).filter(
        (piece) => !last.includes(piece),
    );
    return !isMishap && number(pieces, context) !== undefined;
};
