import type { Context } from '../../../brain/behaviour';
import type {
    RebuildNumber,
    RebuildStyle,
    Surprise,
} from '../../../events/game_events';
import { drawFrom } from './bag';
import { numbers } from './numbers';
import repertoire from './repertoire.json';
import { placeOf, piecesOut, wishOf } from './state';
import { surpriseOf } from './surprise';

// How much show a rebuild is worth, by how many pieces are away from home.
export type Size = 'one' | 'few' | 'some' | 'full';

// What is fixed when a rebuild starts. The numbers after the opener are chosen as he goes.
export interface Programme {
    // Seeds what is drawn on the way.
    readonly key: string;
    readonly size: Size;
    // How many were away from home, which gives the size.
    readonly pieces: number;
    readonly style: RebuildStyle;
    // The first number, if it still fits by then. None for a small job.
    readonly opener: RebuildNumber | undefined;
    // What goes wrong on the way, in a full show, now and then.
    readonly surprise: Surprise | undefined;
}

export interface Scene {
    readonly pieces: number;
    // The openers he could play from where he stands.
    readonly openers: readonly RebuildNumber[];
    // The page was whole again, and it did not last.
    readonly wreckedAgain: boolean;
}

const { sizes } = repertoire;
// Of the page's seed, so that the slots do not go in pairs (the gag and the finale have theirs).
const SHIFTS = { style: 0.59, opener: 0.83 };
// The first rebuild of a page is not left to chance: it has the first of each.
const styles = Object.keys(repertoire.styles) as [
    RebuildStyle,
    ...RebuildStyle[],
];
const openers = repertoire.openers as RebuildNumber[];

const sizeOf = (pieces: number): Size =>
    pieces >= sizes.full
        ? 'full'
        : pieces >= sizes.some
          ? 'some'
          : pieces >= sizes.few
            ? 'few'
            : 'one';

// An opener and a style are for a job of some size.
export const isShow = (size: Size): boolean =>
    size === 'some' || size === 'full';

// The programme of the page's rebuild number `count` (from 0).
export const programme = (
    seed: number,
    count: number,
    { pieces, openers: fitting, wreckedAgain }: Scene,
): Programme => {
    const size = sizeOf(pieces);
    const [opener, ...others] = isShow(size) ? fitting : [];
    return {
        key: `${seed.toString()}/${count.toString()}`,
        size,
        pieces,
        style: wreckedAgain
            ? 'grump'
            : drawFrom(styles, seed + SHIFTS.style, count),
        opener:
            opener &&
            drawFrom([opener, ...others], seed + SHIFTS.opener, count),
        surprise: size === 'full' ? surpriseOf(seed, count) : undefined,
    };
};

// The programme of the rebuild that has just started. The director replays another one by its seed and
// number, or names its style, its opener and what goes wrong.
export const programmeFor = (context: Context): Programme => {
    const { seed, turn } = placeOf(context);
    const {
        seed: replayed,
        count,
        style,
        opener,
        surprise,
    } = wishOf(context) ?? {};
    const { loosePieces = [] } = context;
    const own = programme(seed, turn, {
        pieces: piecesOut(context),
        openers: openers.filter((name) => numbers[name](loosePieces, context)),
        // A replay is the same whatever was wrecked since.
        wreckedAgain:
            replayed === undefined &&
            count === undefined &&
            context.wreckedAgain === true,
    });
    return {
        ...own,
        style: style ?? own.style,
        opener: opener ?? own.opener,
        surprise: surprise ?? own.surprise,
    };
};
