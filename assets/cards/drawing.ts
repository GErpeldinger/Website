import { closedWidth, openWidth, type Edges, type Row } from './edges';

// From the place of a card to the next: its body in the game stays there.
const PLACE = 44;
// A card is drawn this much past its edges on each side, over or under its neighbours.
const PAST = 3.5;
// The widest its icon's end is, and what is beside the name once open: the icon and the gap after it.
const ICON_END = 51;
const BESIDE = 30;
const ICON_ROOM = 13.5;
// The name starts to show once the card is this open.
const NAME_FROM = 0.375;

const px = (length: number): string => `${length.toFixed(2)}px`;

// Draws the row on its cards. Only their faces move and grow: the elements, which the game measures and takes,
// are the closed ones.
export const draw = (
    cards: readonly HTMLElement[],
    edges: Edges,
    row: Row,
    pressed: number,
): void => {
    const closed = closedWidth(row);
    cards.forEach((card, k) => {
        const from = (edges[k] ?? 0) - PAST;
        const wide = (edges[k + 1] ?? 0) + PAST - from;
        const open = Math.max(
            0,
            Math.min(
                1,
                (wide - 2 * PAST - closed) / (openWidth(k, row) - closed),
            ),
        );
        const spare = (wide - (row.names[k] ?? 0) - BESIDE) / 2;
        const look = {
            shift: px(from - (k - 1.5) * PLACE + PAST),
            wide: px(wide),
            icon: px(Math.min(ICON_END, wide)),
            slide: px(open * (spare - ICON_ROOM)),
            seen: Math.max(0, (open - NAME_FROM) / (1 - NAME_FROM)).toFixed(3),
            askew: ((1 - open) * (1 + pressed)).toFixed(3),
        };
        for (const [name, value] of Object.entries(look)) {
            card.style.setProperty(`--${name}`, value);
        }
    });
};
