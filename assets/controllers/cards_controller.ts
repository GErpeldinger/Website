import { Controller } from '@hotwired/stimulus';
import { Accordion } from '../cards/accordion';
import type { Game } from '../game/game';
import { prefersReducedMotion } from '../game/page/page';

// How long a card stays open once a mouse, a finger or the keyboard has left the row.
const MOUSE_MS = 160;
const FINGER_MS = 900;
const KEYBOARD_MS = 60;

// The row of links: the card pointed at, touched or focused opens and shows its name. It needs no game.
export default class extends Controller<HTMLElement> {
    static override targets = ['card'];
    declare readonly cardTargets: HTMLElement[];

    #accordion: Accordion | undefined;
    #places: MutationObserver | undefined;
    // Where the pointer last was, and where it was when the page was left for another.
    #lies: string | undefined;
    #left: string | undefined;

    override connect(): void {
        const accordion = new Accordion(
            this.element,
            this.cardTargets,
            prefersReducedMotion,
        );
        // The game says on each card whether it is in its place, before anything is painted.
        this.#places = new MutationObserver(() => {
            accordion.check();
        });
        for (const card of this.cardTargets) {
            this.#places.observe(card, { attributeFilter: ['data-state'] });
        }
        this.#accordion = accordion;
        this.element.setAttribute('data-ready', 'true');
        if (window.matchMedia('(hover: none)').matches) {
            accordion.introduce();
        }
    }

    override disconnect(): void {
        this.#places?.disconnect();
        this.#accordion?.stop();
        this.element.removeAttribute('data-ready');
    }

    // A finger opens its card as it goes down: the link is one tap away, and its name shows meanwhile.
    // The browser says again where it lies, once the cards have moved under it or the page is back.
    point({ target, type, pointerType, clientX, clientY }: PointerEvent): void {
        const card = this.#at(target);
        if (card >= 0 && (pointerType !== 'touch' || type === 'pointerdown')) {
            const at = `${String(clientX)} ${String(clientY)}`;
            if (at !== this.#left) {
                this.#left = undefined;
                this.#accordion?.look(card, clientX, at === this.#lies);
            }
            this.#lies = at;
        }
    }

    leave({ pointerType }: PointerEvent): void {
        this.#accordion?.leave(
            'pointer',
            pointerType === 'touch' ? FINGER_MS : MOUSE_MS,
        );
    }

    // Not after a click, whose pointer says it all.
    focus({ target }: FocusEvent): void {
        if ((target as Element).matches(':focus-visible')) {
            this.#accordion?.look(this.#at(target));
        }
    }

    blur(): void {
        this.#accordion?.leave('keyboard', KEYBOARD_MS);
    }

    measure(): void {
        this.#accordion?.measure();
    }

    // Kept as it was for the history, the page has a card open under a pointer that has gone.
    back({ persisted }: PageTransitionEvent): void {
        if (persisted) {
            this.#left = this.#lies;
            this.#accordion?.leave('pointer', 0);
        }
    }

    // The monkey can play it.
    lend({ detail: { game } }: CustomEvent<{ game: Game }>): void {
        if (this.#accordion) {
            game.lend(this.#accordion);
        }
    }

    #at(target: EventTarget | null): number {
        return this.cardTargets.findIndex((card) =>
            card.contains(target as Node),
        );
    }
}
