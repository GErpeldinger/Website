import { Application } from '@hotwired/stimulus';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HologramController from '../../../assets/controllers/hologram_controller';
import { select } from '../game/dom';

const mocks = vi.hoisted(() => {
    const hologram = { stop: vi.fn(), turn: vi.fn() };
    return {
        hologram,
        startHologram:
            vi.fn<(options: unknown) => typeof hologram | undefined>(),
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
const play = (tier = 'full'): void => {
    say('game:started', { game: { tier } });
};
// The import settles in a few turns of the queue.
const settle = async (): Promise<void> => {
    await vi.dynamicImportSettled();
};

beforeEach(async () => {
    vi.clearAllMocks();
    mocks.startHologram.mockReturnValue(mocks.hologram);
    html.dataset.timeOfDay = 'dusk';
    document.body.innerHTML = `
        <div class="backdrop" data-controller="hologram"
            data-action="game:started@window->hologram#start game:stopped@window->hologram#stop sky:changed@window->hologram#turn"></div>
        <div data-ground></div>
        <p data-quiet>Hi</p><h1 data-quiet>Name</h1><p>Rest</p>`;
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
