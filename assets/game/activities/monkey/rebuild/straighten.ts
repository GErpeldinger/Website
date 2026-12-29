import { wait, type Act } from '../../../brain/behaviour';
import type { TurnedPiece } from '../../../ports/monkey_pieces';
import { pathHome } from './path_home';
import repertoire from './repertoire.json';
import type { Steps } from './show_number';

const { reach, notice, upright, speed } = repertoire.crooked;
const { swat } = repertoire.slip;

// He sees a piece that hangs badly, with a word about it, runs up to it and jumps.
export function* runUp(
    act: Act,
    homeX: number,
    say: { force?: boolean } = {},
): Steps<void> {
    const { monkeyX = 0 } = act.context();
    const away = homeX - monkeyX;
    yield { type: 'face', direction: away < 0 ? 'left' : 'right' };
    act.say('crooked', undefined, say);
    yield wait(notice);
    yield {
        type: 'go',
        // A far one is slapped from a distance rather than run to.
        to: { x: monkeyX + Math.sign(away) * Math.min(reach, Math.abs(away)) },
        pace: 'run',
        through: true,
    };
    // He leans as he runs, and would leave the ground so.
    yield wait(upright);
    yield { type: 'jump', vx: 0, vy: -speed, top: true };
}

// He slaps them into place. False if none left.
export function* slap(act: Act, pieces: readonly number[]): Steps<boolean> {
    const sent = yield {
        type: 'send',
        pieces,
        path: pathHome('arc', act.context()),
        gap: 0,
    };
    yield { type: 'pose', pose: 'swat', ms: swat };
    return sent === 'done';
}

// One he put back badly. Gives back how many are on their way: it, or none.
export function* straighten(
    act: Act,
    { id, homeX }: TurnedPiece,
): Steps<number> {
    yield* runUp(act, homeX);
    return (yield* slap(act, [id])) ? 1 : 0;
}
