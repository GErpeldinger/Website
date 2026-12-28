import { Controller } from '@hotwired/stimulus';
import type { Point, Tool } from '../game/events/game_events';
import type { Game } from '../game/game';
import type { View } from '../game/input/aim';
import { strayed, TOUCH_SLOP } from '../game/input/slop';

// A finger that went down with a tool in hand: where, on the screen and on the page.
interface Tap {
    pointerId: number;
    client: Point;
    page: Point;
}

// A button's state, for the assistive technology and for the CSS, which reads data attributes only.
const show = (button: Element, on: boolean): void => {
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('data-pressed', String(on));
};

// The visitor's remote. The game controller hands it the running game and the element the hand
// listens on (`game:started`); until then the dock stays hidden, so without JavaScript or without
// the game it is simply not there.
export default class extends Controller {
    static override targets = ['tool', 'gravity'];
    declare readonly toolTargets: HTMLElement[];
    declare readonly gravityTarget: HTMLElement;

    #game: Game | undefined;
    #root: HTMLElement | undefined;
    #unsubscribe: (() => void) | undefined;
    #tool: Tool = 'grab';
    // It places once it lifts, unless it turns out to scroll, to pinch or to slide.
    #tap: Tap | undefined;

    start({ detail }: CustomEvent<{ game: Game; root: HTMLElement }>): void {
        this.#game = detail.game;
        this.#root = detail.root;
        // For the CSS: a finger on a piece takes it, but scrolls with a tool in hand.
        detail.root.setAttribute('data-tool', this.#tool);
        // A rotation or a resize builds the world again, with gravity back on.
        this.#unsubscribe = detail.game.events.on(
            'gravity.changed',
            ({ zero }) => {
                show(this.gravityTarget, zero);
            },
        );
        // The tornado does nothing on a calm game (the CSS hides its button).
        this.element.toggleAttribute('data-calm', detail.game.calm);
        this.element.setAttribute('data-ready', 'true');
    }

    stop(): void {
        this.#unsubscribe?.();
        this.#unsubscribe = undefined;
        this.#game = undefined;
        this.#tap = undefined;
        this.#highlight('grab');
        this.#root?.removeAttribute('data-tool');
        this.#root = undefined;
        show(this.gravityTarget, false);
        this.element.removeAttribute('data-ready');
        this.element.removeAttribute('data-calm');
    }

    select(event: MouseEvent & { params: { tool: Tool } }): void {
        this.#choose(event.params.tool);
        // A keyboard has no pointer to aim with: the game picks the piece nearest the middle of
        // the screen. A click from a pointer has a detail, one from the keyboard has none.
        if (event.detail === 0 && this.#game) {
            this.#place(this.#game.aim(this.#view()));
        }
    }

    // The button only asks: `gravity.changed` shows what the world did.
    gravity({ currentTarget }: Event): void {
        const on = (currentTarget as Element).getAttribute('aria-pressed');
        this.#game?.setZeroGravity(on !== 'true');
    }

    rebuild(): void {
        this.#game?.rebuild();
    }

    // Capturing, ahead of the hand: a press on the scene with a tool in hand places it, and the
    // hand never sees it. A press on the dock is the dock's own.
    place(event: PointerEvent): void {
        this.#tap = undefined;
        // A second finger is a pinch, wherever it lands.
        if (!event.isPrimary) {
            return;
        }
        // A Mac ctrl-click opens the context menu, as for the hand.
        if (!this.#aimed(event) || event.button !== 0 || event.ctrlKey) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        const page = this.#pagePoint(event);
        if (event.pointerType === 'touch') {
            const client = { x: event.clientX, y: event.clientY };
            this.#tap = { pointerId: event.pointerId, client, page };
        } else {
            this.#place(page);
        }
    }

    // Not on the click: an iPhone makes none here, whether because the page's bare elements aren't
    // clickable to it or because `place` prevented the press. Where the finger went down, as a mouse.
    lift({ pointerId, clientX, clientY }: PointerEvent): void {
        const tap = this.#tap;
        if (tap?.pointerId !== pointerId) {
            return;
        }
        this.#tap = undefined;
        if (!strayed(tap.client, { x: clientX, y: clientY }, TOUCH_SLOP)) {
            this.#place(tap.page);
        }
    }

    // The browser took the touch over: a scroll or a pinch.
    forget(): void {
        this.#tap = undefined;
    }

    // A finger that rests opens the menu: it is about to place.
    refuseMenu(event: MouseEvent): void {
        if (this.#tap) {
            event.preventDefault();
        }
    }

    // The click that follows a press, if one does, must not follow a link. The keyboard's clicks
    // have no detail and pass: Enter on a link still works.
    swallow(event: MouseEvent): void {
        if (!this.#aimed(event) || event.detail === 0) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
    }

    escape(event: KeyboardEvent): void {
        if (event.key === 'Escape') {
            this.#choose('grab');
        }
    }

    // A tool is in hand and the event is on the scene, not on the dock, nor on a link that no tool
    // may take from the visitor.
    #aimed(event: Event): boolean {
        const target = event.target as Element;
        return (
            this.#tool !== 'grab' &&
            this.#root?.contains(target) === true &&
            !this.element.contains(target) &&
            !target.closest('[data-out-of-play]')
        );
    }

    #choose(tool: Tool): void {
        if (tool === this.#tool) {
            return;
        }
        this.#highlight(tool);
        this.#game?.events.emit('tool.selected', { tool });
    }

    #highlight(tool: Tool): void {
        this.#tool = tool;
        this.#root?.setAttribute('data-tool', tool);
        for (const button of this.toolTargets) {
            show(button, button.dataset.dockToolParam === tool);
        }
    }

    #pagePoint(event: MouseEvent): Point {
        return {
            x: window.scrollX + event.clientX,
            y: window.scrollY + event.clientY,
        };
    }

    #view(): View {
        return {
            x: window.scrollX,
            y: window.scrollY,
            width: window.innerWidth,
            height: window.innerHeight,
        };
    }

    #place(at: Point): void {
        if (this.#tool === 'bomb') {
            this.#game?.bomb(at);
        } else if (this.#tool === 'tornado') {
            this.#game?.tornado(at);
        }
    }
}
