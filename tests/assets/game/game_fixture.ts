import { onTestFinished, vi } from 'vitest';
import type { Behaviour } from '../../../assets/game/brain/behaviour';
import { EventBus } from '../../../assets/game/events/event_bus';
import type {
    GameEvents,
    Point,
} from '../../../assets/game/events/game_events';
import {
    startGame,
    type Game,
    type GameOptions,
} from '../../../assets/game/game';
import type { LineBook } from '../../../assets/game/lines/speaker';
import type { MonkeyRequest } from '../../../assets/game/ports/monkey';
import type { Motor, Outcome } from '../../../assets/game/ports/motor';
import { byId, drop, rect, select } from './dom';
import { FakeBrowser } from './frame/fake_environment';

// A book where each line these behaviours declare says its own key.
const bookOf = (behaviours: readonly Behaviour[]): LineBook => ({
    locale: 'en',
    pools: Object.fromEntries(
        behaviours
            .flatMap(({ lines = [] }) => lines)
            .map((key) => [key, [key]]),
    ),
});

// The game on the page as it is, stopped at the end of the test. It has no behaviour by default,
// not even the registry's.
export const start = ({
    behaviours = [],
    lines = bookOf(behaviours),
    ...options
}: Partial<GameOptions> = {}): Game => {
    const game = startGame(select('main'), {
        behaviours,
        lines,
        frameEnvironment: new FakeBrowser(),
        ...options,
    });
    onTestFinished(() => {
        game.stop();
        document.body.innerHTML = '';
        vi.restoreAllMocks();
    });
    return game;
};

interface Size {
    // The viewport's width, and where the ground strip starts.
    width: number;
    floor: number;
}

export interface Playing {
    game: Game;
    browser: FakeBrowser;
    // Every event since the game started, in order.
    log: { name: string; payload: unknown }[];
    // What each event of this name said.
    heard: (name: keyof GameEvents) => unknown[];
    // Frames at 60 Hz, for as long as the loop runs and up to `max` of them.
    run: (max?: number) => void;
    // Runs until the loop sleeps, then through the game timers it sleeps to, 10 at most.
    finish: () => void;
    resize: (to: Partial<Size>) => void;
    // Asks the monkey's Motor for a move: its answers arrive in the list.
    ask: (request: MonkeyRequest) => Outcome[];
}

interface PlayOptions extends Partial<GameOptions> {
    width?: number;
    // Lets the first frame, which every game runs once to arm the Brain's idle timer, go by.
    settle?: boolean;
    // The page has a sky, where the planes fly.
    sky?: boolean;
    // What else is in the content.
    more?: string;
}

// The game on a page 1000 px wide and 800 px high, with a block at (500, 300), a locked one at
// (200, 300), and a link at (500, 600): the pieces 0, 1 and 2.
export const play = ({
    width = 1000,
    settle = true,
    sky = false,
    more = '',
    ...options
}: PlayOptions = {}): Playing => {
    document.body.innerHTML = `<div id="scene">
        ${sky ? '<div data-air="high"></div><div data-air="low"></div>' : ''}
        <div id="ground" data-ground></div>
        <main>
            <p id="block" data-physics="block">block</p>
            <p id="locked" data-physics="block" data-grabbable="false">locked</p>
            <a id="link" href="#x" data-physics="link">link</a>
            <p id="plain">plain</p>
            ${more}
        </main>
    </div>`;
    const size = { width, floor: 800 };
    const boxes: Record<string, () => DOMRect> = {
        block: () => rect(450, 280, 100, 40),
        locked: () => rect(150, 280, 100, 40),
        link: () => rect(450, 590, 100, 20),
        ground: () => rect(0, size.floor, size.width, 92),
    };
    for (const [id, box] of Object.entries(boxes)) {
        byId(id).getBoundingClientRect = box;
    }
    const viewport = document.documentElement;
    vi.spyOn(viewport, 'clientWidth', 'get').mockImplementation(
        () => size.width,
    );
    vi.spyOn(viewport, 'clientHeight', 'get').mockReturnValue(800);
    vi.spyOn(viewport, 'scrollHeight', 'get').mockReturnValue(800);

    const browser = new FakeBrowser();
    const events = new EventBus<GameEvents>();
    const log: Playing['log'] = [];
    events.onAny((name, payload) => log.push({ name, payload }));
    const game = start({
        events,
        reducedMotion: false,
        frameEnvironment: browser,
        ...options,
    });

    const run = (max = 2000): void => {
        for (let i = 0; i < max && browser.pending; i++) {
            browser.frame(browser.time + 1000 / 60);
        }
    };
    if (settle) {
        run(1);
        browser.requested = 0;
    }
    return {
        game,
        browser,
        log,
        heard: (name): unknown[] =>
            log.filter((entry) => entry.name === name).map((e) => e.payload),
        run,
        finish: (): void => {
            run();
            for (let i = 0; i < 10 && browser.timeouts.size > 0; i++) {
                browser.fireTimeout();
                run();
            }
        },
        resize: (to): void => {
            Object.assign(size, to);
            window.dispatchEvent(new Event('resize'));
        },
        ask: (request): Outcome[] => {
            const outcomes: Outcome[] = [];
            // The Motor the engine holds takes requests of any actor: this one's are the monkey's.
            const motor: Motor<MonkeyRequest> | undefined =
                game.engine.motor('monkey');
            motor?.perform(
                request,
                (outcome) => outcomes.push(outcome),
                'body',
            );
            return outcomes;
        },
    };
};

// The monkey's behaviours, by the name of their file.
export const monkeys = (files: Record<string, object>): Behaviour[] =>
    Object.entries(files).map(
        ([name, file]) => ({ ...file, id: `monkey/${name}` }) as Behaviour,
    );

export const monkey = (): HTMLElement => select('svg.monkey');

// The visitor pulls the block or the link out of its place, and lets it fall.
export const dropBlock = (): void => {
    drop(byId('block'), { x: 500, y: 300 }, { x: 520, y: 300 });
};
export const dropLink = (): void => {
    drop(byId('link'), { x: 500, y: 600 }, { x: 520, y: 600 });
};

// Where the game's `translate` puts an element.
export const moved = (element: HTMLElement | undefined): Point => {
    const [, x, y] =
        /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(
            element?.style.transform ?? '',
        ) ?? [];
    return { x: Number(x), y: Number(y) };
};
