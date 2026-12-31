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
        jolt: vi.fn(),
        gather: vi.fn(),
    };
    return {
        hologram,
        startHologram:
            vi.fn<
                (options: {
                    onShown: (scenery: Scenery | undefined) => void;
                    onSquirrel: (at: Point) => void;
                    occupied: () => boolean;
                    visitor: () => Point | undefined;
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
const showScenery = vi.fn();
const game = {
    showScenery,
    inBackground: false,
    monkeyInPicture: undefined as Point | undefined,
};
const play = (tier = 'full'): void => {
    say('game:started', { game: Object.assign(game, { tier, events }) });
};
let events: EventBus<GameEvents>;
const explode = (): void => {
    const at = { x: 500, y: 300 };
    events.emit('bomb.exploded', { id: 1, at, radius: 260, freed: [] });
};
// The hologram says that it came or went.
const scenery: Scenery = {
    names: ['bench'],
    scale: 1,
    place: () => undefined,
    hiddenAt: () => [],
};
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
            data-action="game:started@window->hologram#start game:stopped@window->hologram#stop sky:changed@window->hologram#turn board:moved@window->hologram#jolt board:online@window->hologram#gather"></div>
        <div data-ground></div>
        <p data-quiet>Hi</p><h1 data-quiet>Name</h1><p data-clear="9">Rest</p>
        <section data-projectable><i data-meter></i></section><footer data-meter></footer>`;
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
            clear: [select('[data-clear]')],
            meters: [select('i'), select('footer')],
            board: select('section'),
            time: 'dusk',
            reducedMotion: false,
            onShown: expect.any(Function) as unknown,
            onSquirrel: expect.any(Function) as unknown,
            occupied: expect.any(Function) as unknown,
            visitor: expect.any(Function) as unknown,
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
        const { occupied, visitor } =
            mocks.startHologram.mock.lastCall?.[0] ?? {};
        expect(occupied?.()).toBe(false);
        game.inBackground = true;
        expect(occupied?.()).toBe(true);
        game.inBackground = false;
        expect(visitor?.()).toBeUndefined();
        game.monkeyInPicture = { x: 5, y: 6 };
        expect(visitor?.()).toEqual({ x: 5, y: 6 });
        game.monkeyInPicture = undefined;
    });

    it('has the line show what the director wishes, then who is there', async () => {
        play();
        await settle();
        say('board:online', { online: 3 });
        const { gather, jolt } = mocks.hologram;
        gather.mockClear();
        events.emit('line.wished', { online: 10 });
        expect(gather.mock.calls).toEqual([[10]]);
        expect(jolt).not.toHaveBeenCalled();
        events.emit('line.wished', { jolt: 'edge' });
        expect(jolt.mock.calls).toEqual([['edge']]);
        events.emit('line.wished', { online: null });
        expect(gather.mock.calls).toEqual([[10], [3]]);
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

    it('has the page show what it has in the picture, for as long as it is there', async () => {
        play();
        await settle();
        const board = select('section');
        expect(board.dataset.projected).toBeUndefined();
        shown(true);
        expect(board.dataset.projected).toBe('');
        shown(true);
        expect(board.dataset.projected).toBe('');
        shown(false);
        expect(board.dataset.projected).toBeUndefined();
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

    it('goes without a board', async () => {
        select('section').remove();
        play();
        await settle();
        expect(mocks.startHologram).toHaveBeenCalledWith(
            expect.objectContaining({ board: undefined }),
        );
        expect(() => {
            shown(true);
        }).not.toThrow();
    });

    it('has a jolt run for each count that moves, from where it was moved', async () => {
        say('board:moved', { actions: ['bombs'], own: true });
        play();
        await settle();
        const { jolt } = mocks.hologram;
        expect(jolt).not.toHaveBeenCalled();
        say('board:moved', { actions: ['bombs'], own: true });
        say('board:moved', { actions: ['throws', 'repairs'], own: false });
        expect(jolt.mock.calls).toEqual([
            ['box', ['bombs']],
            ['edge', ['throws', 'repairs']],
        ]);
    });

    it('tells it how many visitors are online, said before it came too', async () => {
        const { gather } = mocks.hologram;
        say('board:online', { online: 2 });
        say('board:online', { online: 3 });
        play();
        await settle();
        expect(gather.mock.calls).toEqual([[3]]);
        say('board:online', { online: null });
        expect(gather).toHaveBeenLastCalledWith(null);
        say('game:stopped');
        play();
        await settle();
        expect(gather.mock.calls).toEqual([[3], [null], [null]]);
    });

    it('says that nobody knows until the board does', async () => {
        play();
        await settle();
        expect(mocks.hologram.gather.mock.calls).toEqual([[null]]);
    });

    it('shows the monkey the places of the picture, for as long as it is there', async () => {
        play();
        await settle();
        shown(true);
        expect(showScenery).toHaveBeenCalledExactlyOnceWith(scenery);
        shown(false);
        expect(showScenery).toHaveBeenLastCalledWith(undefined);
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
