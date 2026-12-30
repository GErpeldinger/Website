import '../../styles/blocks/effects.css';
import type { ClockView } from '../clock/clock';
import type { Point } from '../events/game_events';

const SIZE = 170;
// How long one stays, in ms of game time.
const LASTS = 13_000;

// A bomb leaves a mark for a while. It is positioned and sized here; how it looks and fades is the CSS's:
// `[data-scorch]`, in the one layer of them all, `[data-scorches]`.
export class Scorches {
    readonly #parent: HTMLElement;
    readonly #clock: ClockView;
    readonly #limit: number;
    readonly #layer = document.createElement('div');
    // What takes each mark off the page, the oldest first.
    readonly #wipes = new Set<() => void>();

    constructor(parent: HTMLElement, clock: ClockView, limit: number) {
        this.#parent = parent;
        this.#clock = clock;
        this.#limit = limit;
        this.#layer.dataset.scorches = '';
        this.#layer.setAttribute('aria-hidden', 'true');
    }

    add(at: Point): void {
        const mark = document.createElement('div');
        mark.dataset.scorch = '';
        const { style } = mark;
        style.position = 'absolute';
        style.left = `${String(at.x - SIZE / 2)}px`;
        style.top = `${String(at.y - SIZE / 2)}px`;
        style.width = `${String(SIZE)}px`;
        style.height = `${String(SIZE)}px`;
        style.animationDuration = `${String(LASTS)}ms`;
        this.#layer.append(mark);
        // Put there again, it would start every fade over.
        if (!this.#layer.isConnected) {
            this.#parent.append(this.#layer);
        }
        const wipe = (): void => {
            cancel();
            mark.remove();
            this.#wipes.delete(wipe);
            if (this.#wipes.size === 0) {
                this.#layer.remove();
            }
        };
        const cancel = this.#clock.after(LASTS, wipe);
        this.#wipes.add(wipe);
        if (this.#wipes.size > this.#limit) {
            const [oldest] = this.#wipes;
            oldest?.();
        }
    }

    clear(): void {
        for (const wipe of this.#wipes) {
            wipe();
        }
    }
}
