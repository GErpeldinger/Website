import { Controller } from '@hotwired/stimulus';
import type { Game } from '../game/game';
import type { Hologram } from '../game/hologram/hologram';
import { prefersReducedMotion } from '../game/page/page';
import type { TimeOfDay } from '../sky/schedule';

// The hologram behind the page. It comes last: once the content shows and the game runs, on a
// device that has power to spare. Without it, the page is complete.
export default class extends Controller<HTMLElement> {
    #left = new AbortController();
    #hologram: Hologram | undefined;

    override disconnect(): void {
        this.stop();
    }

    start({ detail }: CustomEvent<{ game: Pick<Game, 'tier'> }>): void {
        if (detail.game.tier === 'full') {
            this.#left = new AbortController();
            void this.#start(this.#left.signal);
        }
    }

    stop(): void {
        this.#left.abort();
        this.#hologram?.stop();
        this.#hologram = undefined;
    }

    // The sky changed.
    turn(): void {
        this.#hologram?.turn(this.#time);
    }

    get #time(): TimeOfDay {
        return document.documentElement.dataset.timeOfDay as TimeOfDay;
    }

    async #start(left: AbortSignal): Promise<void> {
        // A chunk that is gone (a deploy) or a driver that refuses the shaders: no hologram.
        try {
            const { startHologram } = await import('../game/hologram/hologram');
            const ground = document.querySelector<HTMLElement>('[data-ground]');
            if (left.aborted || !ground) {
                return;
            }
            this.#hologram = startHologram({
                backdrop: this.element,
                ground,
                texts: [
                    ...document.querySelectorAll<HTMLElement>('[data-quiet]'),
                ],
                time: this.#time,
                reducedMotion: prefersReducedMotion(),
            });
        } catch (error) {
            console.warn(error);
        }
    }
}
