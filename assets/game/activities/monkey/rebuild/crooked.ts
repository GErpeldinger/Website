import type { Act } from '../../../brain/behaviour';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import { armfulThat, deal } from './armful';
import type { Steps } from './show_number';
import { slip } from './slip';
import { runUp } from './straighten';

// A letter, the one that belongs nearest to him, or another piece when he has none. Not a dot, which
// looks the same however it leans.
const pick = (
    pieces: readonly LoosePiece[],
    monkeyX: number,
): LoosePiece | undefined => {
    const away = ({ homeX }: LoosePiece): number => Math.abs(homeX - monkeyX);
    return pieces
        .filter(({ round }) => !round)
        .toSorted(
            (a, b) => Number(b.letter) - Number(a.letter) || away(a) - away(b),
        )[0];
};

// It lands tilted. He sees it, runs up to it, jumps and slaps it straight.
function* tilt(act: Act, pieces: readonly LoosePiece[]): Steps<number> {
    const { monkeyX = 0 } = act.context();
    const letter = pick(pieces, monkeyX);
    if (!letter) {
        return yield* deal(act);
    }
    const astray = { pieces: [letter.id], how: 'crooked', gap: 0 } as const;
    return yield* slip(act, astray, () =>
        runUp(act, letter.homeX, { force: true }),
    );
}

export const crooked = armfulThat(tilt);
