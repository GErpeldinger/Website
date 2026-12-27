import type {
    RebuildNumber,
    RebuildWish,
    RebuildStyle,
} from '../events/game_events';

export interface Show {
    label: string;
    wish: RebuildWish;
}

// Typed against the lists: a number or a style added later cannot be left without a button.
const openers: Record<RebuildNumber, string> = {
    stomp: 'a stomp',
    armful: 'an armful',
    kick: 'a kick run',
    roll: 'the photo rolled home',
    throw: 'a throw',
    carry: 'a plain carry',
};
const styles: Record<RebuildStyle, string> = {
    showman: 'a showman',
    foreman: 'a foreman',
    grump: 'a grump',
};

// The rebuilds to watch on purpose: one for each opener, and one for each style.
export const shows: readonly Show[] = [
    ...Object.entries(openers).map(([opener, name]) => ({
        label: `Rebuild opening with ${name}`,
        wish: { opener: opener as RebuildNumber },
    })),
    ...Object.entries(styles).map(([style, name]) => ({
        label: `Rebuild as ${name}`,
        wish: { style: style as RebuildStyle },
    })),
];
