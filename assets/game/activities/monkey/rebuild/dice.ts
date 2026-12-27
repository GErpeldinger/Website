// The seeded chance of the rebuild: the same key gives the same draws, so a rebuild can be played
// again and nothing has to be remembered.

const HASH_START = 2166136261;
const HASH_PRIME = 16777619;
const STEP = 0x6d2b79f5;
const RANGE = 2 ** 32;

// FNV-1a: two keys that differ by one character start far apart.
const hash = (key: string): number => {
    let sum = HASH_START;
    for (let at = 0; at < key.length; at++) {
        sum = Math.imul(sum ^ key.charCodeAt(at), HASH_PRIME);
    }
    return sum;
};

// Numbers in [0, 1), one at each call (mulberry32).
export const dice = (key: string): (() => number) => {
    let state = hash(key);
    return () => {
        state = (state + STEP) | 0;
        let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
        mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
        return ((mixed ^ (mixed >>> 14)) >>> 0) / RANGE;
    };
};
