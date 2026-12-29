import type { RoofEdge } from './edges';
import type { Asking } from './ways';

// How much more or less a link may cost him.
const WHIM = 0.1;
// The same for a way onto a roof. The one he took last costs him so much more that another one, up to 40 % longer,
// wins whatever his whims.
const ROOF_WHIM = 0.18;
const AGAIN = (1.4 * (1 + ROOF_WHIM)) / (1 - ROOF_WHIM);

// From 0 to 1, always the same for the same two numbers.
const chance = (one: number, other: number): number => {
    const x = Math.sin(one * 127.1 + other * 311.7) * 43758.5453;
    return x - Math.floor(x);
};

// Under reduced motion he hops and leaps onto nothing out there.
const isCalm = ({ roof }: RoofEdge): boolean =>
    roof.links.every(({ kind }) => kind === 'pipe' || kind === 'walk');

// How many times what it takes a link from an edge to another costs him this time, by their numbers: nothing special
// for the first one. `roof`: the one it goes up onto. Undefined when he won't take it.
export const costOf = (
    from: number | undefined,
    to: number,
    { asking, roof }: { asking: Asking; roof: RoofEdge | undefined },
): number | undefined => {
    const { mood = 0, tall = false, last } = asking;
    if (roof && !tall) {
        return isCalm(roof) ? 1 : undefined;
    }
    const again = roof && roof.roof.by === last ? AGAIN : 1;
    return mood === 0 || from === undefined
        ? again
        : again *
              (1 +
                  (roof ? ROOF_WHIM : WHIM) *
                      (2 * chance(from * 97 + to, mood) - 1));
};
