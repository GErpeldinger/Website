import type { Point } from '../game/events/game_events';
import type { Accordion as Played, Reach } from '../game/ports/accordion';
import { draw } from './drawing';
import { closedWidth, edgesOf, spaced, type Edges, type Row } from './edges';
import { Springs } from './springs';
import { pressed, Tune } from './tune';

// How fast the edges of the open card go, and those they push, by themselves and as he plays.
const PACES = { leads: 21, follows: 15 };
const PLAYED = { leads: 11, follows: 9.5 };
// An open card stays this far from the sides of the page.
const MARGIN = 8;
// Under a finger that has no pointer to rest, the names show once, one after the other.
const FIRST_NAME_MS = 1500;
const READ_MS = 600;

// What he looks at a card with.
type Visitor = 'pointer' | 'keyboard';

const isHome = ({ dataset, style }: HTMLElement): boolean =>
    (dataset.state ?? 'pinned') === 'pinned' && style.transform === '';

// The row of three cards. The one looked at opens and shows its name; the monkey plays it when he is lent it.
export class Accordion implements Played {
    readonly #element: HTMLElement;
    readonly #cards: readonly HTMLElement[];
    readonly #isStill: () => boolean;
    readonly #springs: Springs;
    // As it was when a card was last told to open or to close.
    #row: Row;
    #open: number | undefined;
    // What he looks at, and with what he did last.
    readonly #looks = new Map<
        Visitor,
        { card: number; x: number | undefined }
    >();
    #latest: Visitor = 'pointer';
    // Where the pointer is on the open card, from the middle of the row.
    #pointer: number | undefined;
    #watched = false;
    #tune: Tune | undefined;
    #pressed = 0;
    #opened: (() => void) | undefined;
    #waiting: number | undefined;
    #frame: number | undefined;
    #last = 0;

    // `isStill`: the visitor asked for less motion, and a card opens at once.
    constructor(
        element: HTMLElement,
        cards: readonly HTMLElement[],
        isStill: () => boolean,
    ) {
        this.#element = element;
        this.#cards = cards;
        this.#isStill = isStill;
        this.#row = this.#measured;
        this.#springs = new Springs(this.#aim);
        this.#draw();
    }

    // The visitor is at a card: with a pointer, `x` on the screen, or with the keyboard. What he did last opens
    // it: a pointer that lies still may have another card under it, and takes nothing back. The keyboard stays at
    // a card that can't open yet; a pointer says again where it is.
    look(card: number, x?: number, isStill = false): void {
        const by = x === undefined ? 'keyboard' : 'pointer';
        if (!this.#isWhole && by === 'pointer') {
            return;
        }
        this.#looks.set(by, { card, x });
        if (!isStill) {
            this.#latest = by;
        }
        this.#forget();
        if (this.#isWhole) {
            this.#follow();
        }
    }

    // One of the two left: in `ms`, if it doesn't come back, the other has its card, or the row closes.
    leave(by: Visitor, ms: number): void {
        if (this.#looks.delete(by)) {
            this.#wait(ms, () => {
                this.#follow();
            });
        }
    }

    // The page has another size: so may the room of the open card.
    measure(): void {
        this.#show(this.#open);
    }

    // Opens each card in turn, unless something comes first.
    introduce(): void {
        this.#wait(FIRST_NAME_MS, () => {
            this.#name(0);
        });
    }

    // A card may have left its place: the row is then closed at once, as the game knows it. Or it is back, and
    // the keyboard may be at a card.
    check(): void {
        if (this.#isWhole) {
            if (this.#looks.size > 0) {
                this.#follow();
            }
            return;
        }
        this.stop();
        this.#looks.delete('pointer');
        this.#open = this.#pointer = this.#tune = undefined;
        this.#watched = false;
        this.#pressed = 0;
        this.#row = this.#measured;
        this.#springs.jump(this.#aim);
        this.#draw();
    }

    stop(): void {
        this.#forget();
        this.#halt();
    }

    get seat(): Point | undefined {
        const { x, y } = this.#middle;
        return this.#isWhole && !this.#watched
            ? { x: x + window.scrollX, y: y + window.scrollY }
            : undefined;
    }

    play(ms: number): Reach | undefined {
        if (!this.#isWhole) {
            return undefined;
        }
        if (!this.#tune) {
            this.#halt();
            // Its names show no more, but a visitor who is leaving still has to be gone.
            if (!this.#watched) {
                this.#forget();
            }
            this.#tune = new Tune();
            this.#row = this.#measured;
        }
        if (!this.#watched) {
            this.#tune.advance(ms);
            this.#open = this.#tune.card;
        }
        const [from, , , to] = this.#advance(ms);
        const middle = this.#middle.x + window.scrollX;
        return {
            from: middle + from,
            to: middle + to,
            watched: this.#watched,
        };
    }

    rest(): void {
        if (this.#tune) {
            this.#tune = undefined;
            this.#show(this.#watched ? this.#open : undefined);
        }
    }

    get #isWhole(): boolean {
        return this.#cards.every(isHome);
    }

    // Of its top edge, on the screen.
    get #middle(): Point {
        const { left, top, width } = this.#element.getBoundingClientRect();
        return { x: left + width / 2, y: top };
    }

    get #measured(): Row {
        const { x } = this.#middle;
        // What the page keeps for its tools, beside the row.
        const kept =
            parseFloat(getComputedStyle(this.#element).scrollMarginRight) || 0;
        return {
            names: this.#cards.map(
                (card) =>
                    card.querySelector<HTMLElement>('.card-name')
                        ?.offsetWidth ?? 0,
            ),
            room: {
                left: x - MARGIN,
                right: document.documentElement.clientWidth - x - MARGIN - kept,
            },
            held: this.#tune !== undefined,
        };
    }

    get #aim(): Edges {
        return edgesOf(this.#open, this.#row);
    }

    #follow(): void {
        const look =
            this.#looks.get(this.#latest) ?? [...this.#looks.values()][0];
        this.#pointer =
            look?.x === undefined ? undefined : look.x - this.#middle.x;
        this.#watched = look !== undefined;
        this.#show(look?.card);
    }

    // Its time is counted from when it is open: a page that starts paints late.
    #name(card: number): void {
        const isOne = card < this.#cards.length && this.#isWhole;
        this.#show(isOne ? card : undefined);
        if (isOne) {
            this.#opened = (): void => {
                this.#wait(READ_MS, () => {
                    this.#name(card + 1);
                });
            };
        }
    }

    // One thing waits at a time: what comes next takes the place of what was to come.
    #wait(ms: number, then: () => void): void {
        this.#forget();
        this.#waiting = window.setTimeout(then, ms);
    }

    #forget(): void {
        window.clearTimeout(this.#waiting);
        this.#opened = undefined;
    }

    #halt(): void {
        if (this.#frame !== undefined) {
            cancelAnimationFrame(this.#frame);
            this.#frame = undefined;
        }
    }

    #show(card: number | undefined): void {
        this.#open = card;
        this.#row = this.#measured;
        // In his hands, it moves with him.
        if (!this.#tune && this.#frame === undefined) {
            this.#last = performance.now();
            this.#request();
        }
    }

    #request(): void {
        this.#frame = requestAnimationFrame((now) => {
            this.#frame = undefined;
            this.#advance(Math.max(0, now - this.#last));
            this.#last = now;
            // As it is drawn.
            const isFlat = this.#pressed.toFixed(3) === '0.000';
            if (this.#springs.isAt(this.#aim) && isFlat) {
                this.#springs.jump(this.#aim);
                this.#draw();
                this.#opened?.();
            } else {
                this.#request();
            }
        });
    }

    #advance(ms: number): Edges {
        const open = this.#open;
        const { leads, follows } = this.#tune ? PLAYED : PACES;
        const aim = this.#aim;
        if (this.#isStill()) {
            this.#springs.jump(aim);
            this.#pressed = 0;
        } else {
            const paces = aim.map((_, edge) =>
                open === undefined || edge === open || edge === open + 1
                    ? leads
                    : follows,
            ) as [number, number, number, number];
            this.#springs.move(aim, paces, ms);
            this.#pressed = pressed(
                this.#pressed,
                this.#tune && open === undefined,
                ms,
            );
        }
        if (open !== undefined && this.#pointer !== undefined) {
            this.#springs.keep(open, this.#pointer, aim);
        }
        return this.#draw();
    }

    #draw(): Edges {
        const edges = spaced(
            this.#springs.at,
            this.#open ?? 1,
            closedWidth(this.#row),
        );
        draw(this.#cards, edges, this.#row, this.#pressed);
        return edges;
    }
}
