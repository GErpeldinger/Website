import '../../styles/blocks/bubble.css';
import type { ClockView } from '../clock/clock';
import type { EventBus } from '../events/event_bus';
import type { Box, GameEvents, Point } from '../events/game_events';

export interface VoiceOptions {
    // The element the bubble goes into: the scene, whose box starts at the page's origin.
    host: HTMLElement;
    events: EventBus<GameEvents>;
    clock: ClockView;
    // Only the lines of this actor are drawn.
    actor: string;
    // Where the speaker is now, on the page.
    anchor: () => Point;
    // How far under it he is drawn. He eases there, and the bubble with him.
    drop: () => number;
    // How many times as big as his art he is drawn.
    size: () => number;
    // What the visitor sees of the page, in page coordinates.
    viewport: () => Box;
}

// How long a line stays up at least, in ms of game time (the prototype's), and what a long one takes
// to read, a character.
export const LINE_TIME = 3200;
const READ_TIME = 60;
export const lineTime = (text: string): number =>
    Math.max(LINE_TIME, READ_TIME * text.length);
// From the viewport's edges.
const MARGIN = 8;
// How far his hair, his sides and his feet are from the speaker's centre, in his art, and how much farther the
// bubble is. Near the top of what is seen, it comes down as far as his hair, then goes beside him or under him.
const HAIR = 38;
const ABOVE = { him: 35, gap: 23 };
const BESIDE = { him: 22, gap: 12 };
const UNDER = { him: 36, gap: 20 };

const clamp = (value: number, min: number, max: number): number =>
    Math.max(min, Math.min(max, value));

// The speech bubble: one at a time, clear of the speaker's face and kept inside the viewport, gone once
// it has been read. The element is in the page from the start and only its text changes, so that a screen
// reader (`role="status"`, polite) announces each line as it arrives.
export class Voice {
    readonly #options: VoiceOptions;
    readonly #bubble: HTMLElement;
    readonly #unsubscribe: () => void;
    #cancelHide: (() => void) | undefined;
    #cancelSet: (() => void) | undefined;
    #shown = false;
    // Measured when a line is set and when the window is resized, not each frame: reading a
    // size flushes the layout.
    #size = { width: 0, height: 0 };

    constructor(options: VoiceOptions) {
        this.#options = options;
        const bubble = document.createElement('p');
        bubble.className = 'bubble';
        bubble.setAttribute('role', 'status');
        bubble.setAttribute('aria-live', 'polite');
        bubble.dataset.state = 'hidden';
        options.host.append(bubble);
        this.#bubble = bubble;
        this.#unsubscribe = options.events.on('line.said', (line) => {
            if (line.actor === options.actor) {
                this.#say(line.text);
            }
        });
    }

    // Keeps the bubble above the speaker: called whenever he or the viewport moves. `measure`
    // when the bubble itself may have changed size (the window was resized).
    place(measure = false): void {
        const { anchor, drop, viewport } = this.#options;
        const { style } = this.#bubble;
        if (!this.#shown) {
            // Already there when it shows, it doesn't slide.
            style.translate = `0px ${drop().toFixed(1)}px`;
            return;
        }
        if (measure) {
            this.#measure();
        }
        const at = anchor();
        const { x, y } = this.#spot(at, viewport(), 0, drop());
        const seated = this.#spot(at, viewport(), drop(), drop());
        style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        style.translate = `0px ${(seated.y - y).toFixed(1)}px`;
    }

    // Where it goes for a speaker drawn `down` px lower. Above him, unless that is over his face: then it is
    // on the side that has room for it, or under him. `seat` is where he ends, for it to choose once.
    #spot(at: Point, view: Box, down: number, seat: number): Point {
        const { width, height } = this.#size;
        const size = this.#options.size();
        const [above, side, under] = [ABOVE, BESIDE, UNDER].map(
            ({ him, gap }) => him * size + gap,
        ) as [number, number, number];
        const [left, top] = [view.x + MARGIN, view.y + MARGIN];
        const right = view.x + view.width - width - MARGIN;
        const bottom = view.y + view.height - height - MARGIN;
        const y = at.y + down;
        if (at.y + seat - HAIR * size - height >= top) {
            return {
                x: clamp(at.x - width / 2, left, right),
                y: clamp(y - above - height, top, bottom),
            };
        }
        const beside = [at.x + side, at.x - side - width].find(
            (x) => x >= left && x <= right,
        );
        return beside === undefined
            ? {
                  x: clamp(at.x - width / 2, left, right),
                  y: clamp(y + under, top, bottom),
              }
            : { x: beside, y: clamp(y - height / 2, top, bottom) };
    }

    stop(): void {
        this.#unsubscribe();
        this.#cancelHide?.();
        this.#cancelSet?.();
        this.#bubble.remove();
    }

    #say(text: string): void {
        this.#cancelHide?.();
        this.#cancelSet?.();
        this.#cancelSet = undefined;
        if (this.#bubble.textContent === text) {
            // The same words again: a live region announces a change, so it is emptied first
            // and filled on the next frame.
            this.#bubble.textContent = '';
            this.#cancelSet = this.#options.clock.after(0, () => {
                this.#cancelSet = undefined;
                this.#show(text);
            });
        } else {
            this.#show(text);
        }
        this.#cancelHide = this.#options.clock.after(lineTime(text), () => {
            this.#hide();
        });
    }

    #show(text: string): void {
        this.#bubble.textContent = text;
        this.#bubble.dataset.state = 'shown';
        this.#shown = true;
        this.#measure();
        this.place();
    }

    #measure(): void {
        this.#size = {
            width: this.#bubble.offsetWidth,
            height: this.#bubble.offsetHeight,
        };
    }

    #hide(): void {
        this.#cancelHide = undefined;
        this.#shown = false;
        this.#bubble.dataset.state = 'hidden';
        this.#bubble.textContent = '';
    }
}
