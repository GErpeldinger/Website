// A number in [0, 1) that looks drawn, and is always the same for the same place.
const noise = (place: number): number => {
    const wave = Math.sin(place) * 43_758.5453;
    return wave - Math.floor(wave);
};

const shuffled = <Item>(
    items: readonly Item[],
    seed: number,
    round: number,
): Item[] =>
    items
        .map((item, index) => ({
            item,
            rank: noise(seed * 1000 + round * 78.233 + index * 12.9898),
        }))
        .toSorted((a, b) => a.rank - b.rank)
        .map(({ item }) => item);

// The item of turn `turn` (from 0): the first of the list to begin with, then every one of them once
// before any comes back, and never the same twice running. Nothing is remembered: a seed and a turn
// always give the same item.
export const drawFrom = <Item>(
    items: readonly [Item, ...Item[]],
    seed: number,
    turn: number,
): Item => {
    let bag: Item[] = [items[0]];
    let left = turn;
    for (let round = 1; left >= bag.length; round++) {
        left -= bag.length;
        const next = shuffled(items, seed, round);
        bag =
            next[0] === bag.at(-1)
                ? [...next.slice(1), ...next.slice(0, 1)]
                : next;
    }
    return bag[left] ?? items[0];
};
