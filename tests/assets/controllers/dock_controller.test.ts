import { Application } from '@hotwired/stimulus';
import { afterEach, beforeEach, expect, it, vi, type Mock } from 'vitest';
import DockController from '../../../assets/controllers/dock_controller';
import { click as clickOn, lift, pointer, press, select } from '../game/dom';

// The handlers of `gravity.changed`, as the game would call them.
const gravityListeners: ((payload: { zero: boolean }) => void)[] = [];
const unsubscribe = vi.fn();
const game = {
    calm: false,
    events: {
        emit: vi.fn(),
        on: vi.fn(
            (name: string, listener: (payload: { zero: boolean }) => void) => {
                if (name === 'gravity.changed') {
                    gravityListeners.push(listener);
                }
                return unsubscribe;
            },
        ),
    },
    aim: vi.fn(),
    bomb: vi.fn(),
    tornado: vi.fn(),
    setZeroGravity: vi.fn(),
    rebuild: vi.fn(),
};

let application: Application | undefined;

const markup = `
    <div id="root">
    <p id="scene">The scene</p>
    <a id="link" href="#read" data-out-of-play><span>Read</span></a>
    <nav id="dock" data-controller="dock"
        data-action="game:started@window->dock#start game:stopped@window->dock#stop pointerdown@window->dock#place:capture pointerup@window->dock#lift pointercancel@window->dock#forget contextmenu@window->dock#refuseMenu click@window->dock#swallow:capture keydown@window->dock#escape">
        <button id="grab" type="button" aria-pressed="true" data-pressed="true" data-dock-target="tool" data-dock-tool-param="grab" data-action="dock#select">Grab</button>
        <button id="bomb" type="button" aria-pressed="false" data-dock-target="tool" data-dock-tool-param="bomb" data-action="dock#select">Bomb</button>
        <button id="tornado" type="button" aria-pressed="false" data-dock-target="tool" data-dock-tool-param="tornado" data-action="dock#select">Tornado</button>
        <button id="gravity" type="button" aria-pressed="false" data-pressed="false" data-dock-target="gravity" data-action="dock#gravity">Zero gravity</button>
        <button id="rebuild" type="button" data-action="dock#rebuild">Rebuild</button>
    </nav>
    </div>
    <p id="outside">Not the scene</p>`;

const connect = async (): Promise<void> => {
    document.body.innerHTML = markup;
    application = Application.start();
    application.register('dock', DockController);
    await Promise.resolve();
};

const dock = (): HTMLElement => select('nav');
const button = (id: string): HTMLElement => select(`#${id}`);
const scene = (): HTMLElement => select('#scene');

const start = (): void => {
    window.dispatchEvent(
        new CustomEvent('game:started', {
            detail: { game, root: select('#root') },
        }),
    );
};

const pressed = (): string[] =>
    ['grab', 'bomb', 'tornado'].filter(
        (id) => button(id).getAttribute('aria-pressed') === 'true',
    );

const play = async (): Promise<void> => {
    await connect();
    start();
};

const stop = (): void => {
    window.dispatchEvent(new CustomEvent('game:stopped'));
};

// A click from a pointer has a detail, one from the keyboard has none.
const click = (target: Element, detail = 1): MouseEvent =>
    clickOn(target, { detail });
const pick = (id: string, detail = 1): void => {
    click(button(id), detail);
};

const key = (name: string): void => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: name }));
};

// What an element hears of the events the dock lets through.
const heardBy = (target: Element, type: string): Mock => {
    const heard = vi.fn();
    target.addEventListener(type, heard);
    return heard;
};

const scrollTo = (x: number, y: number): void => {
    vi.stubGlobal('scrollX', x);
    vi.stubGlobal('scrollY', y);
};

beforeEach(() => {
    game.calm = false;
    vi.clearAllMocks();
    gravityListeners.length = 0;
});

afterEach(() => {
    application?.stop();
    application = undefined;
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
});

it('stays hidden until the game runs, and again when it stops', async () => {
    await connect();
    expect(dock().hasAttribute('data-ready')).toBe(false);

    start();
    expect(dock().getAttribute('data-ready')).toBe('true');

    stop();
    expect(dock().hasAttribute('data-ready')).toBe(false);
});

// The CSS keeps a finger on a piece for the hand only when no tool is.
it('tells the scene which tool is in hand while the game runs', async () => {
    const inHand = (): string | null =>
        select('#root').getAttribute('data-tool');
    await connect();
    pick('bomb');
    expect(inHand()).toBeNull();
    start();
    expect(inHand()).toBe('bomb');

    pick('tornado');
    expect(inHand()).toBe('tornado');
    key('Escape');
    expect(inHand()).toBe('grab');

    stop();
    expect(inHand()).toBeNull();
    start();
    expect(inHand()).toBe('grab');
});

it('does nothing before the game runs', async () => {
    await connect();

    pick('bomb');
    pick('rebuild');
    pick('gravity');
    const event = press(scene());
    const clicked = click(scene());
    key('Escape');

    expect(clicked.defaultPrevented).toBe(false);
    expect(game.events.emit).not.toHaveBeenCalled();
    expect(game.rebuild).not.toHaveBeenCalled();
    expect(game.setZeroGravity).not.toHaveBeenCalled();
    expect(game.bomb).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
});

it('forgets the game when it stops', async () => {
    await play();
    stop();

    pick('rebuild');
    pick('bomb', 0);

    expect(game.rebuild).not.toHaveBeenCalled();
    expect(game.bomb).not.toHaveBeenCalled();
});

it('selects a tool: one pressed at a time, in aria and in a data attribute', async () => {
    await play();

    pick('bomb');
    expect(pressed()).toEqual(['bomb']);
    expect(button('bomb').dataset.pressed).toBe('true');
    expect(button('grab').dataset.pressed).toBe('false');
    expect(button('tornado').dataset.pressed).toBe('false');

    pick('grab');
    expect(pressed()).toEqual(['grab']);
});

it('tells the game which tool was chosen, only when it changes', async () => {
    await play();

    pick('grab');
    pick('bomb');
    pick('bomb');
    pick('grab');

    expect(game.events.emit.mock.calls).toEqual([
        ['tool.selected', { tool: 'bomb' }],
        ['tool.selected', { tool: 'grab' }],
    ]);
});

it.each(['bomb', 'tornado'] as const)(
    'places a %s where the scene is pressed',
    async (tool) => {
        await play();
        scrollTo(30, 400);
        pick(tool);

        const event = press(scene(), { x: 120, y: 80 });

        expect(game[tool]).toHaveBeenCalledExactlyOnceWith({ x: 150, y: 480 });
        expect(event.defaultPrevented).toBe(true);
    },
);

it('leaves a press alone while Grab is the tool, so the hand can take pieces', async () => {
    await play();
    const stray = heardBy(scene(), 'pointerdown');

    const event = press(scene());

    expect(game.bomb).not.toHaveBeenCalled();
    expect(game.tornado).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(stray).toHaveBeenCalledTimes(1);
});

it('keeps a placing press from reaching the hand', async () => {
    await play();
    pick('bomb');
    const stray = heardBy(scene(), 'pointerdown');

    press(scene());

    expect(stray).not.toHaveBeenCalled();
});

it('ignores a press on the dock itself', async () => {
    await play();
    pick('bomb');

    const event = press(button('rebuild'));

    expect(game.bomb).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
});

it('ignores a press with another button than the main one', async () => {
    await play();
    pick('bomb');

    press(scene(), { button: 2 });

    expect(game.bomb).not.toHaveBeenCalled();
});

it('keeps a pointer click on the scene from following a link while placing', async () => {
    await play();
    pick('bomb');
    const stray = heardBy(scene(), 'click');

    const clicked = click(scene());

    expect(clicked.defaultPrevented).toBe(true);
    expect(stray).not.toHaveBeenCalled();
});

it.each([
    ['a keyboard click on the scene', 'bomb', 0],
    ['a click with Grab selected', 'grab', 1],
] as const)('lets %s through', async (_, tool, detail) => {
    await play();
    pick(tool);
    const stray = heardBy(scene(), 'click');

    const clicked = click(scene(), detail);

    expect(clicked.defaultPrevented).toBe(false);
    expect(stray).toHaveBeenCalledTimes(1);
});

it('lets a pointer click on the dock through while placing', async () => {
    await play();
    pick('bomb');
    const stray = heardBy(dock(), 'click');

    pick('rebuild');

    expect(stray).toHaveBeenCalledTimes(1);
    expect(game.rebuild).toHaveBeenCalledTimes(1);
});

it('fires a tool picked with the keyboard where the game aims, given the view in page coordinates', async () => {
    await play();
    scrollTo(10, 200);
    game.aim.mockReturnValue({ x: 321, y: 654 });

    pick('bomb', 0);
    expect(game.aim).toHaveBeenLastCalledWith({
        x: 10,
        y: 200,
        width: window.innerWidth,
        height: window.innerHeight,
    });
    expect(game.bomb).toHaveBeenCalledExactlyOnceWith({ x: 321, y: 654 });

    pick('tornado', 0);
    expect(game.tornado).toHaveBeenCalledExactlyOnceWith({ x: 321, y: 654 });
});

it('fires the keyboard tool again each time it is activated', async () => {
    await play();

    pick('bomb', 0);
    pick('bomb', 0);

    expect(game.bomb).toHaveBeenCalledTimes(2);
});

it('does not fire when Grab is picked with the keyboard, nor when a tool is picked with the pointer', async () => {
    await play();

    pick('grab', 0);
    pick('bomb', 1);
    pick('tornado', 1);

    expect(game.bomb).not.toHaveBeenCalled();
    expect(game.tornado).not.toHaveBeenCalled();
});

const changeGravity = (zero: boolean): void => {
    for (const listener of gravityListeners) {
        listener({ zero });
    }
};

it('asks for the opposite of what the button shows, and lets the game show the result', async () => {
    await play();

    pick('gravity');
    expect(game.setZeroGravity).toHaveBeenLastCalledWith(true);
    expect(button('gravity').getAttribute('aria-pressed')).toBe('false');

    changeGravity(true);
    pick('gravity');
    expect(game.setZeroGravity).toHaveBeenLastCalledWith(false);
    expect(game.setZeroGravity).toHaveBeenCalledTimes(2);
});

it('shows the gravity the world has, as after a resize turned it back on', async () => {
    await play();

    changeGravity(true);
    expect(button('gravity').getAttribute('aria-pressed')).toBe('true');
    expect(button('gravity').dataset.pressed).toBe('true');

    changeGravity(false);
    expect(button('gravity').getAttribute('aria-pressed')).toBe('false');
    expect(button('gravity').dataset.pressed).toBe('false');
    expect(game.events.on).toHaveBeenCalledWith(
        'gravity.changed',
        expect.any(Function),
    );
});

it('lets go of the old game when it stops: the tool, the gravity, the listener', async () => {
    await play();
    pick('tornado');
    changeGravity(true);
    game.events.emit.mockClear();

    stop();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(pressed()).toEqual(['grab']);
    expect(button('tornado').dataset.pressed).toBe('false');
    expect(button('gravity').getAttribute('aria-pressed')).toBe('false');
    expect(button('gravity').dataset.pressed).toBe('false');
    expect(game.events.emit).not.toHaveBeenCalled();
    press(scene());
    expect(game.tornado).not.toHaveBeenCalled();
});

const FINGER = { pointerType: 'touch', pointerId: 7 } as const;
const touch = (x = 120, y = 80): PointerEvent =>
    press(scene(), { ...FINGER, x, y });
const letGo = (x = 120, y = 80): PointerEvent => lift({ ...FINGER, x, y });

// An iPhone makes no click of a tap on the bare page.
it.each(['bomb', 'tornado'] as const)(
    'places a %s where a finger went down, once it lifts, with no click',
    async (tool) => {
        await play();
        scrollTo(30, 400);
        pick(tool);
        const stray = heardBy(scene(), 'pointerdown');

        const down = touch();
        expect(game[tool]).not.toHaveBeenCalled();
        expect(down.defaultPrevented).toBe(true);
        expect(stray).not.toHaveBeenCalled();

        letGo(126, 88);
        expect(game[tool]).toHaveBeenCalledExactlyOnceWith({ x: 150, y: 480 });
        letGo();
        expect(game[tool]).toHaveBeenCalledTimes(1);
    },
);

it('places once when a click follows the tap, and keeps it from the page', async () => {
    await play();
    pick('bomb');
    const stray = heardBy(scene(), 'click');

    touch();
    letGo();
    const clicked = click(scene());

    expect(game.bomb).toHaveBeenCalledTimes(1);
    expect(clicked.defaultPrevented).toBe(true);
    expect(stray).not.toHaveBeenCalled();
});

it('places after a long press, whose menu it refuses', async () => {
    await play();
    pick('bomb');

    touch();
    const menu = pointer(scene(), 'contextmenu');
    lift({ ...FINGER, x: 120, y: 80, time: 3000 });

    expect(menu.defaultPrevented).toBe(true);
    expect(game.bomb).toHaveBeenCalledTimes(1);
});

it('leaves the menu alone when no finger is about to place', async () => {
    await play();
    expect(pointer(scene(), 'contextmenu').defaultPrevented).toBe(false);

    pick('bomb');
    press(scene());
    expect(pointer(scene(), 'contextmenu').defaultPrevented).toBe(false);

    touch();
    letGo();
    expect(pointer(scene(), 'contextmenu').defaultPrevented).toBe(false);
});

it('places nothing when the browser takes the touch, to scroll or to zoom', async () => {
    await play();
    pick('bomb');

    touch();
    pointer(scene(), 'pointercancel', FINGER);
    letGo();

    expect(game.bomb).not.toHaveBeenCalled();
});

it.each(['#scene', '#rebuild'])(
    'places nothing for two fingers, the second one on %s',
    async (second) => {
        await play();
        pick('bomb');

        touch();
        press(select(second), { ...FINGER, pointerId: 8, isPrimary: false });
        letGo();
        lift({ ...FINGER, pointerId: 8, isPrimary: false });

        expect(game.bomb).not.toHaveBeenCalled();
    },
);

it('places nothing for a finger that slid away', async () => {
    await play();
    pick('bomb');

    touch();
    letGo(131, 80);
    letGo();

    expect(game.bomb).not.toHaveBeenCalled();
});

it('waits for the finger that went down, not for another pointer', async () => {
    await play();
    pick('bomb');

    touch();
    lift({ x: 120, y: 80, pointerId: 1 });
    expect(game.bomb).not.toHaveBeenCalled();

    letGo();
    expect(game.bomb).toHaveBeenCalledTimes(1);
});

it('never places on a click that no finger pressed, nor for a finger left over from a game that stopped', async () => {
    await play();
    pick('bomb');

    click(scene());
    touch();
    stop();
    start();
    pick('bomb');
    letGo();

    expect(game.bomb).not.toHaveBeenCalled();
});

it('does not place on the click of a mouse, which placed on the press', async () => {
    await play();
    pick('bomb');

    touch(0, 0);
    press(scene());
    lift(FINGER);
    click(scene());

    expect(game.bomb).toHaveBeenCalledTimes(1);
});

it('leaves what is outside the scene alone: a press and a click', async () => {
    await play();
    pick('bomb');
    const outside = select('#outside');

    const event = press(outside);
    const clicked = click(outside);

    expect(game.bomb).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(clicked.defaultPrevented).toBe(false);
});

it('leaves a ctrl-press alone, which opens the context menu on a Mac', async () => {
    await play();
    pick('bomb');

    const event = press(scene(), { ctrlKey: true });

    expect(game.bomb).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
});

it('asks the game to rebuild', async () => {
    await play();

    pick('rebuild');

    expect(game.rebuild).toHaveBeenCalledTimes(1);
});

it('goes back to Grab on Escape, and tells the game', async () => {
    await play();
    pick('tornado');
    game.events.emit.mockClear();

    key('Escape');

    expect(pressed()).toEqual(['grab']);
    expect(game.events.emit).toHaveBeenCalledExactlyOnceWith('tool.selected', {
        tool: 'grab',
    });
    press(scene());
    expect(game.tornado).not.toHaveBeenCalled();
});

it('ignores Escape when Grab is already the tool, and any other key', async () => {
    await play();

    key('Escape');
    expect(game.events.emit).not.toHaveBeenCalled();

    pick('bomb');
    game.events.emit.mockClear();
    key('Enter');

    expect(game.events.emit).not.toHaveBeenCalled();
    expect(pressed()).toEqual(['bomb']);
});

it('marks the dock calm when the game is, and unmarks it when the game stops', async () => {
    game.calm = true;
    await play();

    expect(dock().hasAttribute('data-calm')).toBe(true);

    stop();

    expect(dock().hasAttribute('data-calm')).toBe(false);
});

it('leaves the dock as it is when the game is not calm', async () => {
    await play();

    expect(dock().hasAttribute('data-calm')).toBe(false);
});

it.each(['bomb', 'tornado'])(
    'lets a link out of the game open with the %s in hand',
    async (tool) => {
        await play();
        pick(tool);
        const heard = heardBy(select('#link'), 'pointerdown');

        const pressed = press(select('#link span'), FINGER);
        lift(FINGER);
        const clicked = click(select('#link span'));

        expect(heard).toHaveBeenCalledOnce();
        expect(pressed.defaultPrevented).toBe(false);
        expect(clicked.defaultPrevented).toBe(false);
        expect(game.bomb).not.toHaveBeenCalled();
        expect(game.tornado).not.toHaveBeenCalled();
    },
);
