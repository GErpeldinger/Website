import { Controller } from '@hotwired/stimulus';
import type { Game } from '../game/game';
import type { Hologram } from '../game/hologram/hologram';
import { prefersReducedMotion } from '../game/page/page';
import traffic from '../game/sky/air_traffic.json';
import type { TimeOfDay } from '../sky/schedule';

type Playing = Pick<
    Game,
    'tier' | 'reshape' | 'events' | 'showScenery' | 'inBackground'
>;

// What takes the monkey into the background.
const VISIT = 'monkey/sit';

// What the page shows in the hologram's light while it is there. It waits, unseen, until it is
// projected or settled: nothing more to wait for, it shows as the page's own (board_wait.css).
const projectable = (): HTMLElement[] => [
    ...document.querySelectorAll<HTMLElement>('[data-projectable]'),
];

const settle = (): void => {
    for (const element of projectable()) {
        element.dataset.settled = 'true';
    }
};

// Knocked or taken out of its place, the board is seen for good: put back, it must not vanish again.
// The game shows a piece's state on its element before anyone else hears of it.
const settleMoved = (): void => {
    for (const element of projectable()) {
        if (element.matches('[data-state]:not([data-state="pinned"])')) {
            element.dataset.settled = 'true';
        }
    }
};

// Projected, it is no longer a piece of the game, which the visitor could take or break. Without
// the light, it is back at once.
const project = (game: Playing, shown: boolean): void => {
    const projected = projectable();
    if (shown) {
        game.reshape(() => {
            for (const element of projected) {
                // Still unseen, it comes with the picture. Otherwise nothing settles it: a fade
                // half way through finishes, where settling would jump to its end.
                element.dataset.projected =
                    getComputedStyle(element).opacity === '0'
                        ? 'arriving'
                        : 'true';
                element.removeAttribute('data-physics');
            }
        });
        return;
    }
    for (const element of projected) {
        delete element.dataset.projected;
        element.dataset.physics = element.dataset.projectable;
    }
    settle();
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
            const { signal } = this.#left;
            // Watched from here: the board can be moved before the hologram's code comes.
            for (const name of ['item.freed', 'item.grabbed'] as const) {
                signal.addEventListener(
                    'abort',
                    game.events.on(name, settleMoved),
                );
            }
            void this.#start(game, signal);
        } else {
            settle();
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

    // What the hologram has to know of the game. It knows no bomb, no plane and no monkey: only that
    // something shook the air there, and that someone comes into its garden.
    #tell(events: Playing['events'], left: AbortSignal): void {
        const visit =
            (here: boolean) =>
            ({ id }: { id: string }): void => {
                if (id === VISIT) {
                    this.#hologram?.visited(here);
                }
            };
        for (const stop of [
            events.on('bomb.exploded', ({ at }) => {
                this.#hologram?.disturb(at, 1);
            }),
            events.on('page.measured', () => {
                this.#hologram?.place();
            }),
            events.on('jet.passing', ({ at }) => {
                this.#hologram?.disturb(at, traffic.jet.rumble.knock);
            }),
            events.on('behaviour.started', visit(true)),
            events.on('behaviour.ended', visit(false)),
            events.on('squirrel.wished', ({ run }) => {
                this.#hologram?.callSquirrel(run);
            }),
        ]) {
            left.addEventListener('abort', stop);
        }
    }

    async #start(game: Playing, left: AbortSignal): Promise<void> {
        // A chunk that is gone (a deploy) or a driver that refuses the shaders: no hologram.
        try {
            const { startHologram } = await import('../game/hologram/hologram');
            const ground = document.querySelector<HTMLElement>('[data-ground]');
            if (left.aborted) {
                return;
            }
            if (!ground) {
                settle();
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
                onShown: (scenery): void => {
                    this.element.toggleAttribute(
                        'data-lit',
                        scenery !== undefined,
                    );
                    game.showScenery(scenery);
                    project(game, scenery !== undefined);
                },
                occupied: (): boolean => game.inBackground,
                onSquirrel: (at): void => {
                    game.events.emit('squirrel.passing', { at });
                },
            });
            if (!this.#hologram) {
                settle();
            }
            this.#tell(game.events, left);
        } catch (error) {
            settle();
            console.warn(error);
        }
    }
}
