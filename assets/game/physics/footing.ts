import type { Body } from 'matter-js';
import { MONKEY_HEIGHT, MONKEY_WIDTH } from './bodies';

// Where a pinned piece is, in page pixels.
export interface Box {
    left: number;
    right: number;
    top: number;
    bottom: number;
}

export const boxAround = ({ bounds: { min, max } }: Body): Box => ({
    left: min.x,
    right: max.x,
    top: min.y,
    bottom: max.y,
});

// Nothing at all: bodies at rest sink a little in one another, and his corners are rounded.
const LEVEL = 6;

const HALF = MONKEY_WIDTH / 2;
// He comes down past an edge this near: at half his width from it, the sum may round under it.
const HAIR = 1 / 64;

// The top of the first piece under him as he comes down at `x`, his soles at `feet`.
const landing = (x: number, feet: number, pieces: Box[]): number =>
    Math.min(
        ...pieces
            .filter(
                ({ left, right, top }) =>
                    top >= feet - LEVEL &&
                    left < x + HALF - HAIR &&
                    right > x - HALF + HAIR,
            )
            .map(({ top }) => top),
    );

// Standing at `x` with his soles at `feet`, he fits between the pinned pieces, under the top of the
// page, and can walk away: off the end of what he stands on, then again from where he lands.
export const hasWayDown = (x: number, feet: number, pieces: Box[]): boolean => {
    const beside = pieces.filter(
        ({ top, bottom }) =>
            top < feet - LEVEL && bottom > feet - MONKEY_HEIGHT,
    );
    const before = beside.filter(({ right }) => right <= x - HALF + LEVEL);
    const after = beside.filter(({ left }) => left >= x + HALF - LEVEL);
    // One that is on neither side overlaps him.
    if (
        before.length + after.length < beside.length ||
        feet < MONKEY_HEIGHT - LEVEL
    ) {
        return false;
    }
    // How far his middle can go.
    const from = Math.max(...before.map(({ right }) => right)) + HALF;
    const to = Math.min(...after.map(({ left }) => left)) - HALF;
    const falls = (at: number): boolean =>
        at >= from && at <= to && landing(at, feet, pieces) > feet + LEVEL;
    const lefts = [x, ...pieces.map(({ left }) => left - HALF)].filter(falls);
    const rights = [x, ...pieces.map(({ right }) => right + HALF)].filter(
        falls,
    );
    // He goes no further than the first place he falls from, on each side: where he is, if only
    // something loose holds him there.
    return [
        Math.max(...lefts.filter((at) => at <= x)),
        Math.min(...rights.filter((at) => at >= x)),
    ]
        .filter(Number.isFinite)
        .some((at) => {
            const y = landing(at, feet, pieces);
            return y === Infinity || hasWayDown(at, y, pieces);
        });
};
