import type { Point } from '../events/game_events';

// Where the two ends of the row are, on the page.
export interface Reach {
    readonly from: number;
    readonly to: number;
    // The visitor is at a card: the row is his, and keeps that card open.
    readonly watched: boolean;
}

// The page's row of three cards, which the monkey can play. The page draws it and says how it is; the game
// only asks.
export interface Accordion {
    // The middle of its top edge. None while a card is out of its place, or the visitor is at one.
    readonly seat: Point | undefined;
    // This much more of his tune, in his hands. Undefined once a card has left its place.
    play(ms: number): Reach | undefined;
    // He lets go of it.
    rest(): void;
}
