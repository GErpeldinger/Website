import type { Surprise } from '../../../events/game_events';
import { drawFrom } from './bag';
import { dice } from './dice';
import repertoire from './repertoire.json';

const { slots, typo } = repertoire.surprise;
// Of the page's seed, so that it does not go in pairs with the other slots.
const SHIFT = 0.71;

// What only happens now and then, in the page's rebuild number `count` (from 0): nothing in the first
// one, and never the same thing twice running.
export const surpriseOf = (
    seed: number,
    count: number,
): Surprise | undefined => {
    const drawn = drawFrom(
        slots as [Surprise | '', ...(Surprise | '')[]],
        seed + SHIFT,
        count,
    );
    // The rarest, as it is about the owner's name.
    const spared =
        drawn === 'typo' &&
        (count < typo.from ||
            Math.floor(
                dice(`${seed.toString()}/${count.toString()}/typo`)() *
                    typo.oneIn,
            ) > 0);
    return drawn === '' || spared ? undefined : drawn;
};
