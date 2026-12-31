import { Application } from '@hotwired/stimulus';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    onTestFinished,
    vi,
} from 'vitest';
import GameController from '../../../assets/controllers/game_controller';
import { browserEnvironment } from '../../../assets/game/frame/frame';
import { select } from '../game/dom';
import { REQUIRED_FEATURES } from '../../../assets/game/tier/features';
import type { Rhythm } from '../../../assets/game/tier/tier';

// The game entry is imported dynamically, so the test decides when that import settles.
const mocks = vi.hoisted(() => {
    const stop = vi.fn();
    const game = { stop };
    const startGame = vi.fn(() => game);
    const unmountDirector = vi.fn();
    const mountDirector = vi.fn(() => unmountDirector);
    const imports = vi.fn();
    const directorImports = vi.fn();
    const chunk = { gone: false };
    // What the frame-rate probe measures; the probe itself is tested on its own.
    const rhythm: { value: Rhythm | undefined } = { value: undefined };
    const stopProbe = vi.fn();
    const probe = vi.fn<
        (
            environment: unknown,
            pixel: unknown,
        ) => {
            result: Promise<Rhythm | undefined>;
            stop: () => void;
        }
    >(() => ({ result: Promise.resolve(rhythm.value), stop: stopProbe }));
    return {
        stop,
        game,
        startGame,
        mountDirector,
        unmountDirector,
        imports,
        directorImports,
        chunk,
        rhythm,
        probe,
        stopProbe,
    };
});

vi.mock('../../../assets/game/frame/probe', () => ({
    probeFrames: mocks.probe,
}));

// Holds an import until the test opens it.
const gate = (): { promise: Promise<void>; open: () => void } => {
    let open = (): void => undefined;
    const promise = new Promise<void>((resolve) => {
        open = resolve;
    });
    return { promise, open };
};

let gameGate = gate();
let directorGate = gate();
let application: Application | undefined;

// happy-dom has none of the CSS rule classes the feature checks look for.
const stubFeatures = (): void => {
    for (const name of REQUIRED_FEATURES) {
        if (!(name in globalThis)) {
            vi.stubGlobal(name, vi.fn());
        }
    }
};

beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    gameGate = gate();
    directorGate = gate();
    mocks.chunk.gone = false;
    mocks.rhythm.value = { fps: 60, steady: 1 };
    stubFeatures();
    // Not vi.mock: its factory would run once, and the gate only holds the first import.
    vi.doMock('../../../assets/game/game', async () => {
        mocks.imports();
        if (mocks.chunk.gone) {
            throw new Error('Failed to fetch the chunk');
        }
        await gameGate.promise;
        return { startGame: mocks.startGame };
    });
    vi.doMock('../../../assets/game/director/director', async () => {
        mocks.directorImports();
        await directorGate.promise;
        return { mountDirector: mocks.mountDirector };
    });
    vi.useFakeTimers();
    // happy-dom has no font loading API.
    Object.defineProperty(document, 'fonts', {
        configurable: true,
        value: { ready: Promise.resolve() },
    });
});

afterEach(() => {
    application?.stop();
    application = undefined;
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, 'fonts');
});

// Stimulus connects on the next microtask after the registration.
const show = async (html: string): Promise<HTMLElement> => {
    document.body.innerHTML = html;
    application = Application.start();
    application.register('game', GameController);
    await Promise.resolve();
    return select('main');
};

const connect = (attributes = ''): Promise<HTMLElement> =>
    show(`<main data-controller="game"${attributes}></main>`);

// Lets what the last import was waiting for run.
const settle = async (): Promise<void> => {
    await vi.dynamicImportSettled();
    await vi.advanceTimersByTimeAsync(0);
};

const arrive = async (): Promise<void> => {
    gameGate.open();
    await vi.advanceTimersByTimeAsync(100);
    await settle();
};

const directorArrives = async (): Promise<void> => {
    directorGate.open();
    await settle();
};

const leave = async (element: Element): Promise<void> => {
    element.remove();
    await vi.advanceTimersByTimeAsync(0);
};

it('connects to its element and leaves it untouched', async () => {
    const element = await connect();

    expect(
        application?.getControllerForElementAndIdentifier(element, 'game'),
    ).toBeInstanceOf(GameController);
    expect(element.outerHTML).toBe('<main data-controller="game"></main>');
});

it('starts the game on its element once the page has painted and the game loaded', async () => {
    const element = await connect();

    expect(mocks.startGame).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(100);
    expect(mocks.startGame).not.toHaveBeenCalled();

    gameGate.open();
    await settle();

    expect(mocks.startGame).toHaveBeenCalledExactlyOnceWith(element, {
        lines: {},
        tier: 'full',
    });
});

it('gives the game the lines the server rendered', async () => {
    const lines = { locale: 'fr', pools: { grab: ['Pose ça.', 'Hé !'] } };
    const element = await connect(
        ` data-game-lines-value='${JSON.stringify(lines)}'`,
    );
    await arrive();

    expect(mocks.startGame).toHaveBeenCalledExactlyOnceWith(element, {
        lines,
        tier: 'full',
    });
});

it('stops the game when the element leaves the page', async () => {
    const element = await connect();
    await arrive();

    await leave(element);

    expect(mocks.stop).toHaveBeenCalledTimes(1);
});

it('tells the page when the game runs and when it stops', async () => {
    const heard: string[] = [];
    const details: unknown[] = [];
    for (const name of ['game:started', 'game:stopped']) {
        window.addEventListener(
            name,
            (event) => {
                heard.push(name);
                details.push((event as CustomEvent).detail);
            },
            { once: true },
        );
    }
    const element = await connect();
    await arrive();
    expect(heard).toEqual(['game:started']);
    expect(details[0]).toEqual({ game: mocks.game, root: document.body });

    await leave(element);

    expect(heard).toEqual(['game:started', 'game:stopped']);
});

it('never says the game stopped when it never started', async () => {
    const stopped = vi.fn();
    window.addEventListener('game:stopped', stopped, { once: true });
    const element = await connect();

    element.remove();
    await vi.advanceTimersByTimeAsync(100);

    expect(stopped).not.toHaveBeenCalled();
    window.removeEventListener('game:stopped', stopped);
});

it('never starts the game of an element that left before the first paint', async () => {
    const element = await connect();

    element.remove();
    await arrive();

    // The game was not even fetched.
    expect(mocks.imports).not.toHaveBeenCalled();
    expect(mocks.startGame).not.toHaveBeenCalled();
    expect(mocks.stop).not.toHaveBeenCalled();
});

it('never starts the game of an element that left while the game was loading', async () => {
    const element = await connect();
    await vi.advanceTimersByTimeAsync(100);

    await leave(element);
    gameGate.open();
    await settle();

    expect(mocks.startGame).not.toHaveBeenCalled();
});

it('leaves the static page alone when the game chunk is gone, as after a deploy', async () => {
    mocks.chunk.gone = true;
    const element = await connect();
    await arrive();

    expect(mocks.imports).toHaveBeenCalledTimes(1);
    expect(mocks.startGame).not.toHaveBeenCalled();
    expect(element.outerHTML).toBe('<main data-controller="game"></main>');
});

describe('the director panel', () => {
    it('is mounted on the game in development, and removed with it', async () => {
        const element = await connect();
        await arrive();
        await directorArrives();

        expect(mocks.mountDirector).toHaveBeenCalledExactlyOnceWith(mocks.game);
        expect(mocks.unmountDirector).not.toHaveBeenCalled();

        await leave(element);

        expect(mocks.unmountDirector).toHaveBeenCalledTimes(1);
        expect(mocks.stop).toHaveBeenCalledTimes(1);
    });

    it('is not even fetched in a production build', async () => {
        vi.stubEnv('DEV', false);
        await connect();
        await arrive();
        await directorArrives();

        expect(mocks.startGame).toHaveBeenCalledTimes(1);
        expect(mocks.directorImports).not.toHaveBeenCalled();
        expect(mocks.mountDirector).not.toHaveBeenCalled();
    });

    it('is not mounted for an element that left while the panel was loading', async () => {
        const element = await connect();
        await arrive();

        await leave(element);
        await directorArrives();

        expect(mocks.mountDirector).not.toHaveBeenCalled();
        expect(mocks.stop).toHaveBeenCalledTimes(1);
    });

    it('is not mounted when the game never loaded', async () => {
        mocks.chunk.gone = true;
        await connect();
        await arrive();

        expect(mocks.directorImports).not.toHaveBeenCalled();
        expect(mocks.mountDirector).not.toHaveBeenCalled();
    });
});

describe('the static tier', () => {
    const FALLBACK = '<p data-game-target="fallback">Old browser</p>';
    const page = async (): Promise<HTMLElement> => {
        await show(`<main data-controller="game">${FALLBACK}</main>`);
        return select('[data-game-target="fallback"]');
    };

    it('hides the message once the feature checks pass', async () => {
        const message = await page();

        expect(message.hidden).toBe(true);
    });

    it.each(REQUIRED_FEATURES)(
        'keeps the message and never loads the game when %s is missing',
        async (missing) => {
            const kept = Object.getOwnPropertyDescriptor(globalThis, missing);
            Reflect.deleteProperty(globalThis, missing);
            onTestFinished(() => {
                if (kept) {
                    Object.defineProperty(globalThis, missing, kept);
                }
            });
            const message = await page();
            gameGate.open();
            await vi.advanceTimersByTimeAsync(1100);
            await vi.dynamicImportSettled();

            expect(message.hidden).toBe(false);
            expect(mocks.imports).not.toHaveBeenCalled();
            expect(mocks.probe).not.toHaveBeenCalled();
            expect(mocks.startGame).not.toHaveBeenCalled();
        },
    );

    it('hides every message the page carries', async () => {
        await show(
            `<main data-controller="game">${FALLBACK}${FALLBACK}</main>`,
        );

        expect(
            [
                ...document.querySelectorAll<HTMLElement>('[data-game-target]'),
            ].map((element) => element.hidden),
        ).toStrictEqual([true, true]);
    });

    it('works on a page with no message', async () => {
        await connect();
        await arrive();

        expect(mocks.startGame).toHaveBeenCalledTimes(1);
    });
});

describe('the frame-rate probe', () => {
    it('starts the game on the lite tier when the frame rate collapses', async () => {
        const info = vi.spyOn(console, 'info').mockReturnValue();
        mocks.rhythm.value = { fps: 24, steady: 0.5 };
        await connect();
        await arrive();

        expect(mocks.startGame).toHaveBeenCalledWith(expect.anything(), {
            lines: {},
            tier: 'lite',
        });
        expect(info).toHaveBeenCalledExactlyOnceWith(
            expect.stringContaining('24 frames a second, 50 %'),
        );
    });

    it('has nothing to say of a device that gets everything', async () => {
        const info = vi.spyOn(console, 'info').mockReturnValue();
        await connect();
        await arrive();

        expect(mocks.startGame).toHaveBeenCalledTimes(1);
        expect(info).not.toHaveBeenCalled();
    });

    it('watches the frames of a page where a pixel changes', async () => {
        await connect();
        await arrive();

        expect(mocks.probe).toHaveBeenCalledExactlyOnceWith(
            browserEnvironment,
            expect.objectContaining({
                change: expect.any(Function) as unknown,
            }),
        );
    });

    it('starts the game on the full tier when the probe measured nothing', async () => {
        mocks.rhythm.value = undefined;
        await connect();
        await arrive();

        expect(mocks.startGame).toHaveBeenCalledWith(expect.anything(), {
            lines: {},
            tier: 'full',
        });
    });

    it.each([
        ['?version=light', 'lite', 60],
        ['?version=full', 'full', 5],
    ])('is not asked when the address says %s', async (search, tier, fps) => {
        mocks.rhythm.value = { fps, steady: 0.5 };
        const info = vi.spyOn(console, 'info').mockReturnValue();
        history.replaceState(null, '', `/${search}`);
        onTestFinished(() => {
            history.replaceState(null, '', '/');
        });
        await connect();
        await arrive();
        expect(mocks.probe).not.toHaveBeenCalled();
        expect(mocks.startGame).toHaveBeenCalledWith(expect.anything(), {
            lines: {},
            tier,
        });
        expect(info).not.toHaveBeenCalled();
    });

    it('waits for the probe before starting the game', async () => {
        let finish: (rhythm: Rhythm) => void = () => undefined;
        mocks.probe.mockImplementationOnce(() => ({
            result: new Promise<Rhythm>((resolve) => {
                finish = resolve;
            }),
            stop: mocks.stopProbe,
        }));
        await connect();
        await arrive();
        expect(mocks.startGame).not.toHaveBeenCalled();

        finish({ fps: 60, steady: 1 });
        await vi.advanceTimersByTimeAsync(0);

        expect(mocks.startGame).toHaveBeenCalledTimes(1);
    });

    it('is aborted with the element, and starts nothing', async () => {
        const element = await connect();
        expect(mocks.probe).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(100);
        expect(mocks.probe).toHaveBeenCalledTimes(1);
        expect(mocks.stopProbe).not.toHaveBeenCalled();

        await leave(element);
        gameGate.open();
        await settle();

        expect(mocks.stopProbe).toHaveBeenCalledTimes(1);
        expect(mocks.startGame).not.toHaveBeenCalled();
    });
});
