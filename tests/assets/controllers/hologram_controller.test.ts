import { Application } from '@hotwired/stimulus';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HologramController from '../../../assets/controllers/hologram_controller';
import { EventBus } from '../../../assets/game/events/event_bus';
import type {
    GameEvents,
    Point,
} from '../../../assets/game/events/game_events';
import type { Scenery } from '../../../assets/game/ports/scenery';
import { select } from '../game/dom';

const mocks = vi.hoisted(() => {
    const hologram = {
        stop: vi.fn(),
        turn: vi.fn(),
        disturb: vi.fn(),
        visited: vi.fn(),
        callSquirrel: vi.fn(),
        place: vi.fn(),
    };
    return {
        hologram,
        startHologram:
            vi.fn<
                (options: {
                    onShown: (scenery: Scenery | undefined) => void;
                    onSquirrel: (at: Point) => void;
                    occupied: () => boolean;
                }) => typeof hologram | undefined
            >(),
    };
});
vi.mock('../../../assets/game/hologram/hologram', () => ({
    startHologram: mocks.startHologram,
}));

let application: Application | undefined;
const html = document.documentElement;
const say = (name: string, detail?: unknown): void => {
    window.dispatchEvent(new CustomEvent(name, { detail }));
};
const reshape = vi.fn<(change: () => void) => void>();
const showScenery = vi.fn();
const game = { reshape, showScenery, inBackground: false };
const play = (tier = 'full'): void => {
    say('game:started', { game: Object.assign(game, { tier, events }) });
};
let events: EventBus<GameEvents>;
const explode = (): void => {
    const at = { x: 500, y: 300 };
    events.emit('bomb.exploded', { id: 1, at, radius: 260, freed: [] });
};
// The hologram says that it came or went.
const scenery: Scenery = { names: ['bench'], place: () => undefined };
const shown = (on: boolean): void => {
    mocks.startHologram.mock.lastCall?.[0].onShown(on ? scenery : undefined);
};
// The import settles in a few turns of the queue.
const settle = async (): Promise<void> => {
    await vi.dynamicImportSettled();
};

beforeEach(async () => {
    vi.clearAllMocks();
    events = new EventBus();
    mocks.startHologram.mockReturnValue(mocks.hologram);
    html.dataset.timeOfDay = 'dusk';
    document.body.innerHTML = `
        <div class="backdrop" data-controller="hologram"
            data-action="game:started@window->hologram#start game:stopped@window->hologram#stop sky:changed@window->hologram#turn"></div>
        <div data-ground></div>
        <p data-quiet>Hi</p><h1 data-quiet>Name</h1><p>Rest</p>
        <section data-projectable="block" data-physics="block"></section>`;
    application = Application.start();
    application.register('hologram', HologramController);
    await Promise.resolve();
});

afterEach(() => {
    application?.stop();
    document.body.innerHTML = '';
    delete html.dataset.timeOfDay;
    vi.restoreAllMocks();
});

describe('the hologram controller', () => {
    it('starts the hologram once the game runs', async () => {
        await settle();
        expect(mocks.startHologram).not.toHaveBeenCalled();
        play();
        await settle();
        expect(mocks.startHologram).toHaveBeenCalledExactlyOnceWith({
            backdrop: select('.backdrop'),
            ground: select('[data-ground]'),
            texts: [...document.querySelectorAll('[data-quiet]')],
            time: 'dusk',
            reducedMotion: false,
            onShown: expect.any(Function) as unknown,
            onSquirrel: expect.any(Function) as unknown,
            occupied: expect.any(Function) as unknown,
        });
    });

    it('says when the visitor asks for less motion', async () => {
        vi.spyOn(window, 'matchMedia').mockReturnValue({
            matches: true,
        } as MediaQueryList);
        play();
        await settle();
        expect(mocks.startHologram).toHaveBeenCalledWith(
            expect.objectContaining({ reducedMotion: true }),
        );
    });

    it('leaves a slow device without it', async () => {
        play('lite');
        await settle();
        expect(mocks.startHologram).not.toHaveBeenCalled();
    });

    it('turns with the sky', async () => {
        say('sky:changed');
        play();
        await settle();
        html.dataset.timeOfDay = 'night';
        say('sky:changed');
        expect(mocks.hologram.turn).toHaveBeenCalledExactlyOnceWith('night');
    });

    it('feels each bomb, for as long as it is there', async () => {
        play();
        explode();
        await settle();
        expect(mocks.hologram.disturb).not.toHaveBeenCalled();
        explode();
        expect(mocks.hologram.disturb).toHaveBeenCalledExactlyOnceWith(
            { x: 500, y: 300 },
            1,
        );
        say('game:stopped');
        explode();
        expect(mocks.hologram.disturb).toHaveBeenCalledTimes(1);

        // Once each, after another start too.
        play();
        await settle();
        explode();
        expect(mocks.hologram.disturb).toHaveBeenCalledTimes(2);
    });

    it('is placed again with the page', async () => {
        play();
        await settle();
        expect(mocks.hologram.place).not.toHaveBeenCalled();

        events.emit('page.measured', undefined);

        expect(mocks.hologram.place).toHaveBeenCalledTimes(1);
    });

    it('trembles as a jet passes, less than under a bomb', async () => {
        play();
        await settle();

        events.emit('jet.passing', { at: { x: 640, y: 200 } });

        expect(mocks.hologram.disturb).toHaveBeenCalledExactlyOnceWith(
            { x: 640, y: 200 },
            0.45,
        );
        say('game:stopped');
        events.emit('jet.passing', { at: { x: 640, y: 200 } });
        expect(mocks.hologram.disturb).toHaveBeenCalledTimes(1);
    });

    it('tells it of who comes to sit in the scene, and leaves', async () => {
        play();
        await settle();
        const { visited } = mocks.hologram;
        const him = { actor: 'monkey', kind: 'activity' } as const;
        const visit = (id: string): void => {
            events.emit('behaviour.started', { ...him, id, resumed: false });
        };
        const leave = (id: string): void => {
            events.emit('behaviour.ended', { ...him, id, by: 'done' });
        };
        visit('monkey/smoke');
        expect(visited).not.toHaveBeenCalled();
        visit('monkey/sit');
        expect(visited.mock.calls).toEqual([[true]]);
        leave('monkey/smoke');
        expect(visited).toHaveBeenCalledTimes(1);
        leave('monkey/sit');
        expect(visited.mock.calls).toEqual([[true], [false]]);
        say('game:stopped');
        visit('monkey/sit');
        expect(visited).toHaveBeenCalledTimes(2);
    });

    it('knows whether he is still in the scene, whatever he does there', async () => {
        play();
        await settle();
        const { occupied } = mocks.startHologram.mock.lastCall?.[0] ?? {};
        expect(occupied?.()).toBe(false);
        game.inBackground = true;
        expect(occupied?.()).toBe(true);
        game.inBackground = false;
    });

    it('calls its squirrel, and tells the game that it passes', async () => {
        play();
        await settle();
        events.emit('squirrel.wished', { run: 'bins' });
        expect(mocks.hologram.callSquirrel).toHaveBeenCalledExactlyOnceWith(
            'bins',
        );
        const passing = vi.fn();
        events.on('squirrel.passing', passing);
        mocks.startHologram.mock.lastCall?.[0].onSquirrel({ x: 1, y: 2 });
        expect(passing.mock.calls[0]?.[0]).toEqual({ at: { x: 1, y: 2 } });
    });

    it('goes without the bombs where there is no hologram', async () => {
        mocks.startHologram.mockReturnValue(undefined);
        play();
        await settle();
        expect(explode).not.toThrow();
    });

    it('stops with the game, once, and starts again with it', async () => {
        play();
        await settle();
        say('game:stopped');
        say('game:stopped');
        expect(mocks.hologram.stop).toHaveBeenCalledTimes(1);
        play();
        await settle();
        expect(mocks.startHologram).toHaveBeenCalledTimes(2);
    });

    it('projects the board once the game lets go of it, and gives it back', async () => {
        play();
        await settle();
        const board = select('section');
        shown(true);
        expect(board.dataset).toMatchObject({ physics: 'block' });
        expect(board.dataset.projected).toBeUndefined();
        reshape.mock.lastCall?.[0]();
        expect(board.dataset.projected).toBe('true');
        expect(board.dataset.physics).toBeUndefined();

        shown(false);
        expect(board.dataset.projected).toBeUndefined();
        expect(board.dataset.physics).toBe('block');
        // The game measures it again, with nothing left to change.
        expect(reshape).toHaveBeenCalledTimes(2);
        reshape.mock.lastCall?.[0]();
        expect(board.dataset.physics).toBe('block');
    });

    it('shows the monkey the places of the picture, for as long as it is there', async () => {
        play();
        await settle();
        shown(true);
        expect(showScenery).toHaveBeenCalledExactlyOnceWith(scenery);
        shown(false);
        expect(showScenery).toHaveBeenLastCalledWith(undefined);
    });

    it('says on the page that it is there, for what lies in its light', async () => {
        const isLit = (): boolean => select('.backdrop').matches('[data-lit]');
        play();
        await settle();
        expect(isLit()).toBe(false);

        shown(true);
        expect(isLit()).toBe(true);
        shown(false);
        expect(isLit()).toBe(false);
    });

    it('brings in a board that was not seen yet, as part of the picture', async () => {
        play();
        await settle();
        const board = select('section');
        // What the stylesheet gives a board that still waits for the hologram.
        board.style.opacity = '0';
        shown(true);
        reshape.mock.lastCall?.[0]();
        expect(board.dataset.projected).toBe('arriving');
    });

    it('lets a board half faded in finish, rather than jump', async () => {
        play();
        await settle();
        const board = select('section');
        board.style.opacity = '0.5';
        shown(true);
        reshape.mock.lastCall?.[0]();
        expect(board.dataset.projected).toBe('true');
        // Settling would drop the fade where it is.
        expect(board.dataset.settled).toBeUndefined();
    });

    it('leaves the board waiting until it is projected', async () => {
        play();
        await settle();
        shown(true);
        expect(select('section').dataset.settled).toBeUndefined();
    });

    it.each(['item.freed', 'item.grabbed'] as const)(
        'ends the wait for good when the game takes the board out of its place (%s)',
        async (name) => {
            play();
            const board = select('section');
            // The game shows the state on the element before anyone else hears of it.
            const move = (state: string): void => {
                board.dataset.state = state;
                events.emit(name, {
                    id: 1,
                    kind: 'block',
                    by: 'bomb',
                    at: { x: 0, y: 0 },
                });
            };
            // Another piece moved: the board still waits.
            move('pinned');
            expect(board.dataset.settled).toBeUndefined();
            move('loose');
            expect(board.dataset.settled).toBe('true');
            await settle();
        },
    );

    it('no longer watches the pieces once the game stops', async () => {
        play();
        await settle();
        say('game:stopped');
        const board = select('section');
        board.dataset.state = 'loose';
        events.emit('item.freed', { id: 1, kind: 'block', by: 'bomb' });
        expect(board.dataset.settled).toBeUndefined();
    });

    it('stops the wait as soon as the hologram goes', async () => {
        play();
        await settle();
        shown(false);
        expect(select('section').dataset.settled).toBe('true');
    });

    it.each([
        ['on a slow device', 'lite', (): void => undefined],
        [
            'without WebGL2',
            'full',
            (): void => {
                mocks.startHologram.mockReturnValue(undefined);
            },
        ],
        [
            'when the hologram fails',
            'full',
            (): void => {
                vi.spyOn(console, 'warn').mockReturnValue();
                mocks.startHologram.mockImplementation(() => {
                    throw new Error('Shader: no');
                });
            },
        ],
        [
            'without the ground',
            'full',
            (): void => {
                select('[data-ground]').remove();
            },
        ],
    ])('stops the wait %s', async (_, tier, spoil) => {
        spoil();
        play(tier);
        await settle();
        expect(select('section').dataset.settled).toBe('true');
    });

    it('stops with the page', async () => {
        play();
        await settle();
        select('.backdrop').remove();
        await Promise.resolve();
        expect(mocks.hologram.stop).toHaveBeenCalledTimes(1);
    });

    it('does not start when the game stopped before its code came', async () => {
        play();
        say('game:stopped');
        await settle();
        expect(mocks.startHologram).not.toHaveBeenCalled();
    });

    it('needs the ground', async () => {
        select('[data-ground]').remove();
        play();
        await settle();
        expect(mocks.startHologram).not.toHaveBeenCalled();
    });

    it('leaves the page as it is when the hologram fails', async () => {
        const warn = vi.spyOn(console, 'warn').mockReturnValue();
        const error = new Error('Shader: no');
        mocks.startHologram.mockImplementation(() => {
            throw error;
        });
        play();
        await settle();
        expect(warn).toHaveBeenCalledExactlyOnceWith(error);
        say('sky:changed');
        say('game:stopped');
        expect(mocks.hologram.stop).not.toHaveBeenCalled();
    });
});
