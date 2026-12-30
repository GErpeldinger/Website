import type { Point } from '../events/game_events';
import { scrollOffset } from '../page/page';
import { PointerTracker } from './pointer_tracker';
import { strayed, TOUCH_SLOP } from './slop';

// What the visitor's hand can do to the game.
export interface InputHooks {
    // The piece an element belongs to, if the visitor may take it; `at` is where the press is on
    // the page, for what is taken by its place and not by its element, and `pointerType` what pressed (both
    // absent for a native drag).
    pick(
        target: Element | null,
        at?: Point,
        pointerType?: string,
    ): number | undefined;
    grab(id: number, at: Point): boolean;
    drag(to: Point): void;
    release(velocity: Point): void;
    // Where the pointer is, for the tornado to follow.
    aim(x: number): void;
    // Something happened that may start the loop.
    wake(): void;
    // A press on it can be a click: held, it says that it is none.
    isLink(id: number): boolean;
    // Once `ms` of the game's time have passed.
    after(ms: number, callback: () => void): void;
}

export interface InputOptions {
    root: HTMLElement;
    hooks: InputHooks;
    // Every listener is attached with it: aborting it detaches them all.
    signal: AbortSignal;
    // How far the page is scrolled; the window's, unless a test says otherwise.
    scroll?: () => Point;
}

// A mouse grabs as soon as it moves past this, in CSS pixels. Not before, or a click on a link
// would free it and let it fall.
const MOUSE_SLOP = 4;
// A press this long on a link, in ms, takes it where it is: longer than a click, and before a finger tires.
const HOLD = 500;
// The click of a release comes within this many ms of it.
const CLICK_WINDOW = 50;

interface Gesture {
    pointerId: number;
    id: number;
    touch: boolean;
    // Where the press began: on the screen, for the slop, and on the page, for the grab.
    startClient: Point;
    startPage: Point;
    client: Point;
    held: boolean;
}

// Turns pointer events into grabs, drags and throws. Pointer events cover mouse, pen and touch: a
// finger takes a piece as a mouse does, since the CSS keeps a piece from scrolling the page.
export class Input {
    readonly #hooks: InputHooks;
    readonly #scroll: () => Point;
    readonly #tracker = new PointerTracker();
    #gesture: Gesture | undefined;
    // When a drag ended, by the event's own clock: the click it produces, right after, must not
    // follow a link or press a button. A click long after is the keyboard's.
    #releasedAt: number | undefined;

    constructor({ root, hooks, signal, scroll }: InputOptions) {
        this.#hooks = hooks;
        this.#scroll = scroll ?? scrollOffset;

        root.addEventListener('pointerdown', this.#press, { signal });
        root.addEventListener('dragstart', this.#refuseDrag, { signal });
        root.addEventListener('contextmenu', this.#refuseMenu, { signal });
        window.addEventListener('click', this.#click, {
            signal,
            capture: true,
        });
        window.addEventListener('pointermove', this.#move, { signal });
        window.addEventListener('pointerup', this.#lift, { signal });
        window.addEventListener('pointercancel', this.#lose, { signal });
        window.addEventListener('blur', this.#blur, { signal });
        window.addEventListener('scroll', this.#follow, { signal });
        // Not passive: the browser only lets a listener cancel the scroll if it says so.
        window.addEventListener('touchmove', this.#refuseScroll, {
            signal,
            passive: false,
        });
    }

    // The visitor has something in hand (not a press that has yet to take hold).
    get held(): boolean {
        return this.#gesture?.held === true;
    }

    // The screen's coordinates plus the scroll: CSS pixels either way, so a Retina display
    // changes nothing.
    #toPage(client: Point): Point {
        const scroll = this.#scroll();
        return { x: client.x + scroll.x, y: client.y + scroll.y };
    }

    // The listeners are properties, handed over as they are.
    readonly #press = (event: PointerEvent): void => {
        // A second finger is a pinch: it takes nothing, and what the first one had is let go.
        if (!event.isPrimary) {
            this.#end();
            return;
        }
        // Ctrl-click is a right click on a Mac.
        if (this.#gesture || event.button !== 0 || event.ctrlKey) {
            return;
        }
        const client = { x: event.clientX, y: event.clientY };
        const startPage = this.#toPage(client);
        const id = this.#hooks.pick(
            event.target as Element | null,
            startPage,
            event.pointerType,
        );
        if (id === undefined) {
            return;
        }
        const touch = event.pointerType === 'touch';
        this.#tracker.reset();
        this.#tracker.add(startPage, event.timeStamp);
        const gesture = {
            pointerId: event.pointerId,
            id,
            touch,
            startClient: client,
            startPage,
            client,
            held: false,
        };
        this.#gesture = gesture;
        if (this.#hooks.isLink(id)) {
            this.#hooks.after(HOLD, () => {
                if (this.#gesture === gesture && !gesture.held) {
                    this.#grab(gesture);
                }
            });
        }
        if (!touch) {
            // No text selection, no native drag.
            event.preventDefault();
        }
    };

    // The browser's own drag of a link or an image.
    readonly #refuseDrag = (event: DragEvent): void => {
        if (this.#hooks.pick(event.target as Element | null) !== undefined) {
            event.preventDefault();
        }
    };

    // A finger that rests opens the menu: on a piece, it is about to take it.
    readonly #refuseMenu = (event: MouseEvent): void => {
        if (this.#gesture) {
            event.preventDefault();
        }
    };

    // What is taken by its place may lie on the page itself, which scrolls: from the first move, or
    // it is too late. On a piece the CSS sees to it, and a second finger is a pinch.
    readonly #refuseScroll = (event: TouchEvent): void => {
        if (
            this.#gesture &&
            event.touches.length === 1 &&
            this.#hooks.pick(event.target as Element | null) === undefined
        ) {
            event.preventDefault();
        }
    };

    // A scroll under a still pointer moves the point the piece is held at.
    readonly #follow = (): void => {
        if (this.#gesture?.held) {
            this.#hooks.drag(this.#toPage(this.#gesture.client));
        }
    };

    readonly #move = (event: PointerEvent): void => {
        const client = { x: event.clientX, y: event.clientY };
        const page = this.#toPage(client);
        this.#hooks.aim(page.x);
        const gesture = this.#gesture;
        if (gesture?.pointerId !== event.pointerId) {
            return;
        }
        gesture.client = client;
        this.#tracker.add(page, event.timeStamp);
        if (gesture.held) {
            this.#hooks.drag(page);
            return;
        }
        const slop = gesture.touch ? TOUCH_SLOP : MOUSE_SLOP;
        if (strayed(gesture.startClient, client, slop)) {
            this.#grab(gesture);
        }
    };

    #grab(gesture: Gesture): void {
        if (!this.#hooks.grab(gesture.id, gesture.startPage)) {
            this.#gesture = undefined;
            return;
        }
        gesture.held = true;
        this.#hooks.drag(this.#toPage(gesture.client));
        this.#hooks.wake();
    }

    readonly #lift = (event: PointerEvent): void => {
        if (this.#gesture?.pointerId === event.pointerId) {
            this.#end(this.#tracker.velocity(event.timeStamp), event.timeStamp);
        }
    };

    // The browser took the gesture over.
    readonly #lose = (event: PointerEvent): void => {
        if (this.#gesture?.pointerId === event.pointerId) {
            this.#end();
        }
    };

    readonly #blur = (): void => {
        this.#end();
    };

    // The gesture is over: a held piece is let go with `velocity`. `releasedAt` is the pointerup's
    // timestamp.
    #end(velocity: Point = { x: 0, y: 0 }, releasedAt?: number): void {
        const gesture = this.#gesture;
        this.cancel();
        if (gesture?.held) {
            this.#hooks.release(velocity);
            this.#releasedAt = releasedAt;
        }
    }

    // Forgets the gesture without a release: the game let go of it (the page was measured again).
    cancel(): void {
        this.#gesture = undefined;
    }

    readonly #click = (event: MouseEvent): void => {
        const releasedAt = this.#releasedAt;
        this.#releasedAt = undefined;
        if (
            releasedAt !== undefined &&
            event.timeStamp - releasedAt <= CLICK_WINDOW
        ) {
            event.preventDefault();
            event.stopPropagation();
        }
    };
}
