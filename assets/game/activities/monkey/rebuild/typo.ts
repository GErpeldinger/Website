import { wait, type Act } from '../../../brain/behaviour';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import { armfulThat } from './armful';
import repertoire from './repertoire.json';
import type { Steps } from './show_number';
import { slip } from './slip';

const { gap } = repertoire.armful;
const { alike, back, notice } = repertoire.typo;

// The same letter twice, most likely: nobody would see them swapped.
const areAlike = (a: LoosePiece, b: LoosePiece): boolean =>
    Math.abs(a.area - b.area) <= alike * Math.max(a.area, b.area);

// The two letters closest to each other, both of the name or both of the role, of those that do not look
// alike. Half of an i is no letter: swapped, nobody would read a misspelling.
export const pairOf = (
    pieces: readonly LoosePiece[],
): readonly LoosePiece[] => {
    const letters = pieces
        .filter(({ letter }) => letter)
        .toSorted((a, b) => a.id - b.id);
    const pairs = letters.flatMap((a, index) =>
        letters
            .slice(index + 1)
            .filter((b) => a.ofName === b.ofName && !areAlike(a, b))
            .map((b) => [a, b] as const),
    );
    return (
        pairs.toSorted(([a, b], [c, d]) => b.id - a.id - (d.id - c.id))[0] ?? []
    );
};

// He deals two letters into each other's place. He steps back, sees it, swears, and swaps them.
function* misspell(act: Act, pieces: readonly LoosePiece[]): Steps<number> {
    const pair = pairOf(pieces);
    const ids = pair.map(({ id }) => id);
    return yield* slip(act, { pieces: ids, how: 'swapped', gap }, function* () {
        const { monkeyX = 0 } = act.context();
        const middle =
            pair.reduce((sum, { homeX }) => sum + homeX, 0) / pair.length;
        const isLeft = middle < monkeyX;
        yield {
            type: 'go',
            to: { x: monkeyX + (isLeft ? back : -back) },
            through: true,
        };
        yield { type: 'face', direction: isLeft ? 'left' : 'right' };
        act.say('typo', undefined, { force: true });
        yield wait(notice);
    });
}

export const typo = armfulThat(misspell, (pieces) => pairOf(pieces).length > 0);
