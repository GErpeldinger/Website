import { Controller } from '@hotwired/stimulus';
import type { Game } from '../game/game';
import type { Hologram } from '../game/hologram/hologram';
import { prefersReducedMotion } from '../game/page/page';
import type { TimeOfDay } from '../sky/schedule';

type Playing = Pick<Game, 'tier' | 'reshape' | 'events'>;

// What the page shows in the hologram's light while it is there: no longer a piece of the game,
// which the visitor could take or break. Without the light, it is back at once.
const project = (game: Playing, shown: boolean): void => {
    const projected = [
        ...document.querySelectorAll<HTMLElement>('[data-projectable]'),
    ];
    if (shown) {
        game.reshape(() => {
            for (const element of projected) {
                element.dataset.projected = 'true';
                element.removeAttribute('data-physics');
            }
        });
        return;
    }
    for (const element of projected) {
        delete element.dataset.projected;
        element.dataset.physics = element.dataset.projectable;
    }
    game.reshape(() => undefined);
};

// The hologram behind the page. It comes last: once the content shows and the game runs, on a
// device that has power to spare. Without it, the page is complete.
export default class extends Controller<HTMLElement> {
    #left = new AbortController();
    #hologram: Hologram | undefined;

    override disconnect(): void {
        this.stop();
    }

    start({ detail: { game } }: CustomEvent<{ game: Playing }>): void {
        if (game.tier === 'full') {
            this.#left = new AbortController();
            void this.#start(game, this.#left.signal);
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

    async #start(game: Playing, left: AbortSignal): Promise<void> {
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
                onShown: (shown): void => {
                    project(game, shown);
                },
            });
            // The hologram knows no bomb: only that something blew up there.
            left.addEventListener(
                'abort',
                game.events.on('bomb.exploded', ({ at }) => {
                    this.#hologram?.disturb(at);
                }),
            );
        } catch (error) {
            console.warn(error);
        }
    }
}
