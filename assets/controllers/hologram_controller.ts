import { Controller } from '@hotwired/stimulus';
import type { Point } from '../game/events/game_events';
import type { Game } from '../game/game';
import type { Hologram } from '../game/hologram/hologram';
import { prefersReducedMotion } from '../game/page/page';
import traffic from '../game/sky/air_traffic.json';
import type { TimeOfDay } from '../sky/schedule';
import type { Audience, Moved } from './board_controller';

type Playing = Pick<
    Game,
    'tier' | 'events' | 'showScenery' | 'inBackground' | 'monkeyInPicture'
>;

// What takes the monkey into the background.
const VISIT = 'monkey/sit';

// The hologram behind the page. It comes last: once the content shows and the game runs, on a
// device that has power to spare. Without it, the page is complete.
export default class extends Controller<HTMLElement> {
    #left = new AbortController();
    #hologram: Hologram | undefined;
    // Told before the hologram is there, too.
    #online: number | null = null;

    override disconnect(): void {
        this.stop();
    }

    start({ detail: { game } }: CustomEvent<{ game: Playing }>): void {
        if (game.tier === 'full') {
            this.#left = new AbortController();
            const { signal } = this.#left;
            void this.#start(game, signal);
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

    // Some counts moved: his own from the box by the road, another visitor's from the far end of the line.
    jolt({ detail: { actions, own } }: CustomEvent<Moved>): void {
        this.#hologram?.jolt(own ? 'box' : 'edge', actions);
    }

    // How many visitors are online now, or null while nobody knows.
    gather({ detail: { online } }: CustomEvent<Audience>): void {
        this.#online = online;
        this.#hologram?.gather(online);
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
            events.on('line.wished', ({ jolt, online }) => {
                if (jolt) {
                    this.#hologram?.jolt(jolt);
                }
                if (online !== undefined) {
                    this.#hologram?.gather(online ?? this.#online);
                }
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
            if (left.aborted || !ground) {
                return;
            }
            const board =
                document.querySelector<HTMLElement>('[data-projectable]') ??
                undefined;
            this.#hologram = startHologram({
                backdrop: this.element,
                ground,
                texts: [
                    ...document.querySelectorAll<HTMLElement>('[data-quiet]'),
                ],
                clear: [
                    ...document.querySelectorAll<HTMLElement>('[data-clear]'),
                ],
                meters: [
                    ...document.querySelectorAll<HTMLElement>('[data-meter]'),
                ],
                board,
                time: this.#time,
                reducedMotion: prefersReducedMotion(),
                onShown: (scenery): void => {
                    this.element.toggleAttribute(
                        'data-lit',
                        scenery !== undefined,
                    );
                    game.showScenery(scenery);
                    // What the page has in the picture shows with it, and goes with it.
                    board?.toggleAttribute(
                        'data-projected',
                        scenery !== undefined,
                    );
                },
                occupied: (): boolean => game.inBackground,
                visitor: (): Point | undefined => game.monkeyInPicture,
                onSquirrel: (at): void => {
                    game.events.emit('squirrel.passing', { at });
                },
            });
            this.#hologram?.gather(this.#online);
            this.#tell(game.events, left);
        } catch (error) {
            console.warn(error);
        }
    }
}
