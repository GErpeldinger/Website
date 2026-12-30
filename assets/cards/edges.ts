// The four edges of the three cards, from left to right, in px from the middle of the row.
export type Edges = readonly [number, number, number, number];

export interface Row {
    // How wide each name is written.
    names: readonly number[];
    // How far an edge may go on each side.
    room: { left: number; right: number };
    // In the monkey's hands: the cards are closer, and lean half as far to a side, or his arm would be too short.
    held: boolean;
}

// From one card to the next, closed.
const CLOSED = { free: 44, held: 32 };
// What an open one has around its name: its icon, and room at the ends.
const AROUND = { free: 50, held: 42 };
// A card pushed by its neighbour keeps this part of its width.
const LEAST = 0.7;

const by = ({ held }: Row): 'free' | 'held' => (held ? 'held' : 'free');

export const closedWidth = (row: Row): number => CLOSED[by(row)];

// As wide as its name, but never past the side of the page. The one in the middle opens both ways.
export const openWidth = (card: number, row: Row): number => {
    const { names, room } = row;
    const closed = closedWidth(row);
    const most = [
        room.left - closed / 2,
        2 * (Math.min(room.left, room.right) - closed),
        room.right - closed / 2,
    ];
    return Math.min(
        (names[card] ?? 0) + AROUND[by(row)],
        most[card] ?? Infinity,
    );
};

// Closed, or with one card open: the left one to the left, the right one to the right, so that it covers all
// the places it can have when closed, and a pointer stays on it.
export const edgesOf = (open: number | undefined, row: Row): Edges => {
    const closed = closedWidth(row);
    const widths = [0, 1, 2].map((card) =>
        card === open ? openWidth(card, row) : closed,
    ) as [number, number, number];
    const side = 1 - (open ?? 1);
    const more = widths[0] + widths[1] + widths[2] - 3 * closed;
    const start =
        (-3 * closed - more * (1 + side) + (row.held ? side * closed : 0)) / 2;
    const second = start + widths[0];
    const third = second + widths[1];
    return [start, second, third, third + widths[2]];
};

// The same edges once no card is narrower than a part of itself: the open one pushes the others.
export const spaced = (edges: Edges, open: number, closed: number): Edges => {
    const least = closed * LEAST;
    const all = [...edges] as [number, number, number, number];
    const at = (index: number): number => all[index] ?? 0;
    all[open + 1] = Math.max(at(open + 1), at(open) + least);
    for (let left = open - 1; left >= 0; left--) {
        all[left] = Math.min(at(left), at(left + 1) - least);
    }
    for (let right = open + 2; right < all.length; right++) {
        all[right] = Math.max(at(right), at(right - 1) + least);
    }
    return all;
};
