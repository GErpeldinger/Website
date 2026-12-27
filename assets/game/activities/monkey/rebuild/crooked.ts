import { wait, type Act } from '../../../brain/behaviour';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import { armfulThat, deal } from './armful';
import repertoire from './repertoire.json';
import type { Steps } from './show_number';
import { slip } from './slip';

const { reach, notice, upright, speed } = repertoire.crooked;

// A letter of the name, the one that belongs nearest to him, or another piece when he has none.
const pick = (
    pieces: readonly LoosePiece[],
    monkeyX: number,
): LoosePiece | undefined => {
    const away = ({ homeX }: LoosePiece): number => Math.abs(homeX - monkeyX);
    return pieces.toSorted(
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
    return yield* slip(act, astray, function* () {
        const away = letter.homeX - monkeyX;
        yield { type: 'face', direction: away < 0 ? 'left' : 'right' };
        act.say('crooked', undefined, { force: true });
        yield wait(notice);
        yield {
            type: 'walk',
            // A far one is slapped from a distance rather than run to.
            x: monkeyX + Math.sign(away) * Math.min(reach, Math.abs(away)),
            pace: 'run',
            through: true,
        };
        // He leans as he runs, and would leave the ground so. `stand` would wait for ever for the
        // ground if gravity went off.
        yield wait(upright);
        yield { type: 'jump', vx: 0, vy: -speed, top: true };
    });
}

export const crooked = armfulThat(tilt);
