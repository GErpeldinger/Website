import type { Act, Context } from '../../../brain/behaviour';
import type { LoosePiece } from '../../../ports/monkey_pieces';

// The same world without the pieces left for the end: whatever reads it to choose what to bring
// home, at the start of a number or in the middle of it, cannot take one of them.
export const hiding = (
    act: Act,
    aside: (context: Context) => readonly LoosePiece[],
): Act => ({
    ...act,
    context: (): Context => {
        const context = act.context();
        const hidden = aside(context);
        return {
            ...context,
            loosePieces: (context.loosePieces ?? []).filter(
                (piece) => !hidden.includes(piece),
            ),
        };
    },
});
