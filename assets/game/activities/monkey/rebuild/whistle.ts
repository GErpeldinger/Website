import type { Act } from '../../../brain/behaviour';
import { pathHome } from './path_home';
import repertoire from './repertoire.json';
import type { ShowNumber, Steps } from './show_number';
import { gone } from './state';

const { least, call, gap } = repertoire.whistle;

// He whistles, and they stand up and hop home one after the other, without him.
function* callHome(act: Act, letters: readonly number[]): Steps<number> {
    act.say('whistle', undefined, { force: true });
    yield { type: 'pose', pose: 'whistle', ms: call };
    const context = act.context();
    const { loosePieces = [] } = context;
    const lying = letters.filter((id) =>
        loosePieces.some((piece) => piece.id === id),
    );
    yield {
        type: 'send',
        pieces: lying,
        path: pathHome('hop', context),
        gap,
    };
    return gone(lying, act.context());
}

// The letters that lie about, those of the name and of the role, and the two halves of an i, in the
// order they are read. They hop, so they need gravity,
// and enough of them to lie still: one in the air flies home without standing up.
export const whistle: ShowNumber = (pieces, { grounded, zeroGravity }) => {
    const letters = pieces
        .filter(({ letter, ofName }) => letter || ofName)
        .toSorted((a, b) => a.id - b.id);
    const still = letters.filter(({ calm }) => calm).length;
    return still >= least && grounded === true && zeroGravity !== true
        ? {
              pieces: letters,
              fit: 1,
              run: (act) =>
                  callHome(
                      act,
                      letters.map(({ id }) => id),
                  ),
          }
        : undefined;
};
