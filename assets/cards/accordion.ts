import { draw } from './drawing';
import { edgesOf, spaced, type Edges, type Row } from './edges';
import { Springs } from './springs';

// How fast the edges of the open card go, and those they push.
const LEADS = 21;
const FOLLOWS = 15;
// An open card stays this far from the sides of the page.
const MARGIN = 8;
// Under a finger that has no pointer to rest, the names show once, one after the other.
const FIRST_NAME_MS = 1500;
const READ_MS = 600;

// What he looks at a card with.
type Visitor = 'pointer' | 'keyboard';

const isHome = ({ dataset, style }: HTMLElement): boolean =>
    (dataset.state ?? 'pinned') === 'pinned' && style.transform === '';

// The row of three cards. The one looked at opens and shows its name.
export class Accordion {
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
        this.#open = this.#pointer = undefined;
        this.#row = this.#measured;
        this.#springs.jump(this.#aim);
        this.#draw();
    }

    stop(): void {
        this.#forget();
        if (this.#frame !== undefined) {
            cancelAnimationFrame(this.#frame);
            this.#frame = undefined;
        }
    }

    get #isWhole(): boolean {
        return this.#cards.every(isHome);
    }

    get #middle(): number {
        const { left, width } = this.#element.getBoundingClientRect();
        return left + width / 2;
    }

    get #measured(): Row {
        const x = this.#middle;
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
        };
    }

    get #aim(): Edges {
        return edgesOf(this.#open, this.#row);
    }

    #follow(): void {
        const look =
            this.#looks.get(this.#latest) ?? [...this.#looks.values()][0];
        this.#pointer =
            look?.x === undefined ? undefined : look.x - this.#middle;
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

    #show(card: number | undefined): void {
        this.#open = card;
        this.#row = this.#measured;
        if (this.#frame === undefined) {
            this.#last = performance.now();
            this.#request();
        }
    }

    #request(): void {
        this.#frame = requestAnimationFrame((now) => {
            this.#frame = undefined;
            this.#advance(Math.max(0, now - this.#last));
            this.#last = now;
            if (this.#springs.isAt(this.#aim)) {
                this.#springs.jump(this.#aim);
                this.#draw();
                this.#opened?.();
            } else {
                this.#request();
            }
        });
    }

    #advance(ms: number): void {
        const open = this.#open;
        const aim = this.#aim;
        if (this.#isStill()) {
            this.#springs.jump(aim);
        } else {
            const paces = aim.map((_, edge) =>
                open === undefined || edge === open || edge === open + 1
                    ? LEADS
                    : FOLLOWS,
            ) as [number, number, number, number];
            this.#springs.move(aim, paces, ms);
        }
        if (open !== undefined && this.#pointer !== undefined) {
            this.#springs.keep(open, this.#pointer, aim);
        }
        this.#draw();
    }

    #draw(): void {
        const edges = spaced(this.#springs.at, this.#open ?? 1);
        draw(this.#cards, edges, this.#row);
    }
}
