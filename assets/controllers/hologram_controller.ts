import { Controller } from '@hotwired/stimulus';
import type { Point, StillCause } from '../game/events/game_events';
import type { Game } from '../game/game';
import type { Lack } from '../game/hologram/context';
import type { SiteOptions } from '../game/hologram/site';
import type { Hologram } from '../game/hologram/hologram';
import type { Still } from '../game/hologram/still/still';
import { prefersReducedMotion } from '../game/page/page';
import type { Scenery } from '../game/ports/scenery';
import traffic from '../game/sky/air_traffic.json';
import { askedIn } from '../game/tier/version';
import type { TimeOfDay } from '../sky/schedule';
import type { Audience, Moved } from './board_controller';

type Playing = Pick<
    Game,
    'tier' | 'events' | 'showScenery' | 'inBackground' | 'monkeyInPicture'
>;

// What takes the monkey into the background.
const VISIT = 'monkey/sit';

// A chunk that is gone (a deploy) or a driver that refuses the shaders: the console says so, and the page goes on.
const tried = async <Result>(
    work: () => Promise<Result>,
): Promise<Result | 'failed'> => {
    try {
        return await work();
    } catch (error) {
        console.warn(error);
        return 'failed';
    }
};

// The hologram behind the page. It comes last: once the content shows and the game runs, on a
// device that has power to spare. A still picture of it takes its place anywhere else.
export default class extends Controller<HTMLElement> {
    #left = new AbortController();
    #hologram: Hologram | undefined;
    #still: Still | undefined;
    // Told before the hologram is there, too.
    #online: number | null = null;

    override disconnect(): void {
        this.stop();
    }

    start({ detail: { game } }: CustomEvent<{ game: Playing }>): void {
        this.#left = new AbortController();
        void this.#start(game, this.#left.signal);
    }

    stop(): void {
        this.#left.abort();
        this.#picture?.stop();
        this.#hologram = undefined;
        this.#still = undefined;
    }

    // The sky changed.
    turn(): void {
        this.#picture?.turn(this.#time);
    }

    // Some counts moved: his own from the box by the road, another visitor's from the far end of the line.
    jolt({ detail: { actions, own } }: CustomEvent<Moved>): void {
        this.#picture?.jolt(own ? 'box' : 'edge', actions);
    }

    // How many visitors are online now, or null while nobody knows.
    gather({ detail: { online } }: CustomEvent<Audience>): void {
        this.#online = online;
        this.#picture?.gather(online);
    }

    // The one that is there.
    get #picture(): Hologram | Still | undefined {
        return this.#hologram ?? this.#still;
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
                this.#picture?.place();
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
                    this.#picture?.jolt(jolt);
                }
                if (online !== undefined) {
                    this.#picture?.gather(online ?? this.#online);
                }
            }),
        ]) {
            left.addEventListener('abort', stop);
        }
    }

    async #start(game: Playing, left: AbortSignal): Promise<void> {
        const ground = document.querySelector<HTMLElement>('[data-ground]');
        if (!ground) {
            return;
        }
        const board =
            document.querySelector<HTMLElement>('[data-projectable]') ??
            undefined;
        const site = {
            backdrop: this.element,
            ground,
            texts: [...document.querySelectorAll<HTMLElement>('[data-quiet]')],
            clear: [...document.querySelectorAll<HTMLElement>('[data-clear]')],
            meters: [...document.querySelectorAll<HTMLElement>('[data-meter]')],
            board,
            onShown: (scenery: Scenery | undefined): void => {
                this.element.toggleAttribute('data-lit', scenery !== undefined);
                game.showScenery(scenery);
                // What the page has in the picture shows with it, and goes with it.
                board?.toggleAttribute('data-projected', scenery !== undefined);
            },
            visitor: (): Point | undefined => game.monkeyInPicture,
        };
        const asked = askedIn(location.search);
        const lack =
            game.tier === 'full'
                ? await tried(() => this.#light(site, game, left))
                : asked
                  ? 'asked'
                  : 'slow';
        if (lack) {
            await tried(() => this.#draw(site, left));
        }
        if (left.aborted) {
            return;
        }
        this.#picture?.gather(this.#online);
        this.#tell(game.events, left);
        if (this.#still && lack) {
            game.events.emit('picture.stilled', { cause: lack });
            await tried(() => this.#explain(lack, left));
        } else if (this.#hologram && asked) {
            await tried(() => this.#explain('chosen', left));
        }
    }

    // What the page says of its version, for good. Nothing to who has the page everybody has.
    async #explain(
        cause: StillCause | 'chosen',
        left: AbortSignal,
    ): Promise<void> {
        const notice = document.querySelector<HTMLElement>('[data-version]');
        const { showNotice } = await import('../game/hologram/still/notice');
        if (notice && !left.aborted) {
            left.addEventListener('abort', showNotice(notice, cause));
        }
    }

    // The hologram itself, or what the browser lacks for it.
    async #light(
        site: SiteOptions,
        game: Playing,
        left: AbortSignal,
    ): Promise<Lack | undefined> {
        const { startHologram } = await import('../game/hologram/hologram');
        if (left.aborted) {
            return undefined;
        }
        const started = startHologram({
            ...site,
            time: this.#time,
            reducedMotion: prefersReducedMotion(),
            anyway: askedIn(location.search) === 'full',
            occupied: (): boolean => game.inBackground,
            onSquirrel: (at): void => {
                game.events.emit('squirrel.passing', { at });
            },
        });
        if (typeof started === 'string') {
            return started;
        }
        this.#hologram = started;
        return undefined;
    }

    // Its still picture.
    async #draw(site: SiteOptions, left: AbortSignal): Promise<void> {
        const { startStill } = await import('../game/hologram/still/still');
        if (!left.aborted) {
            this.#still = startStill({ ...site, time: this.#time });
        }
    }
}
