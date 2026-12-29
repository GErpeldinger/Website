import type { Facing } from './monkey';

// What the game tells the monkey's behaviours of his world: the page's width and where he stands,
// in page pixels, and whether he is on his feet.
export interface MonkeyWorld {
    readonly pageWidth: number;
    // What a notch covers of its sides, the wider of the two.
    readonly pageInset: number;
    readonly monkeyX: number;
    // The y of the top of his head.
    readonly monkeyTop: number;
    // His soles are at the floor, not on a piece above it.
    readonly onFloor: boolean;
    readonly grounded: boolean;
    // By his hands, from the edge of a piece.
    readonly hanging: boolean;
    // In the page and not in the visitor's hand.
    readonly free: boolean;
    readonly facing: Facing;
    // Nothing weighs anything: he swims.
    readonly zeroGravity: boolean;
    // He is in the background, on his way or at rest: nothing of the page reaches him but a hand.
    readonly inBackground: boolean;
    // The pieces he can sit on where he stands, up in the page.
    readonly seats: readonly number[];
    readonly perched: boolean;
    // He is at rest there, no longer on his way.
    readonly seated: boolean;
    // The places he can go to there. None without a background.
    readonly places: readonly string[];
}

declare module '../brain/behaviour' {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- adds the fields above
    interface ContextFields extends MonkeyWorld {}
}
