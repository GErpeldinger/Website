// Pull left, push, pull right, push, both arms, push: the card that each of his moves opens.
const MOVES = [undefined, 0, undefined, 2, undefined, 1] as const;
const BEAT = 620;
// Pushed together, the cards lean this much more, and take about this long to, in ms.
const PRESSED = 1.2;
const PRESSING = 120;
const LETTING_GO = 90;

// The tune he knows, from its first beat.
export class Tune {
    #ms = 0;

    advance(ms: number): void {
        this.#ms += ms;
    }

    get card(): number | undefined {
        return MOVES[Math.floor(this.#ms / BEAT) % MOVES.length];
    }
}

// How much the cards are pressed together after `ms`, from 0. `pushed` is undefined when nobody plays.
export const pressed = (
    from: number,
    pushed: boolean | undefined,
    ms: number,
): number => {
    const to = pushed ? PRESSED : 0;
    const pace = pushed === undefined ? LETTING_GO : PRESSING;
    return to + (from - to) * Math.exp(-ms / pace);
};
