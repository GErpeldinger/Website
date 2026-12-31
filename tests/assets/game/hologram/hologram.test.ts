import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    onTestFinished,
    vi,
    type Mock,
} from 'vitest';
import {
    startHologram,
    type Hologram,
    type HologramOptions,
} from '../../../../assets/game/hologram/hologram';
import type { LineOptions } from '../../../../assets/game/hologram/line/line';
import type { SquirrelOptions } from '../../../../assets/game/hologram/squirrel/squirrel';
import type { Shot } from '../../../../assets/game/hologram/projector';
import { project } from '../../../../assets/game/projection/project';
import { blend, looks } from '../../../../assets/game/projection/looks';
import { LOW_PAGE } from '../../../../assets/game/projection/view';
import type { Picture } from '../../../../assets/game/projection/pen';
import type {
    Habitat,
    Scene,
    SceneObject,
} from '../../../../assets/game/projection/scene';
import { FakeBrowser } from '../frame/fake_environment';

// The projector has its own test: this one keeps what it is asked for.
const mocks = vi.hoisted(() => ({
    contexts: [] as unknown[],
    loads: [] as Picture[],
    shots: [] as Shot[],
    refused: undefined as Error | undefined,
    squirrels: [] as FakeSquirrel[],
    lines: [] as FakeLine[],
}));
interface FakeLine {
    options: LineOptions;
    place: Mock;
    arrive: Mock;
    gather: Mock;
    jolt: Mock;
    scare: Mock;
    vanish: Mock;
    stop: Mock;
}
// It is the real one: this counts its calls.
vi.mock('../../../../assets/game/projection/project', { spy: true });
// So do the power line and the squirrel.
vi.mock('../../../../assets/game/hologram/line/line', () => ({
    PowerLine: class implements FakeLine {
        place = vi.fn();
        arrive = vi.fn();
        gather = vi.fn();
        jolt = vi.fn();
        scare = vi.fn();
        vanish = vi.fn();
        stop = vi.fn();
        constructor(readonly options: LineOptions) {
            mocks.lines.push(this);
        }
    },
}));
interface FakeSquirrel {
    options: SquirrelOptions;
    asleep: boolean | undefined;
    shy: boolean | undefined;
    come: Mock;
    scare: Mock;
    vanish: Mock;
    stop: Mock;
}
vi.mock('../../../../assets/game/hologram/squirrel/squirrel', () => ({
    Squirrel: class implements FakeSquirrel {
        asleep: boolean | undefined;
        shy: boolean | undefined;
        come = vi.fn();
        scare = vi.fn();
        vanish = vi.fn();
        stop = vi.fn();
        constructor(readonly options: SquirrelOptions) {
            mocks.squirrels.push(this);
        }
    },
}));
vi.mock('../../../../assets/game/hologram/projector', () => ({
    Projector: class {
        constructor(gl: unknown) {
            if (mocks.refused) {
                throw mocks.refused;
            }
            mocks.contexts.push(gl);
        }
        load(picture: Picture): void {
            mocks.loads.push(picture);
        }
        draw(shot: Shot): void {
            mocks.shots.push(shot);
        }
    },
}));

const scene: Scene = {
    camera: { eye: [0, 1, -10], yaw: 0, focus: 10 },
    floor: 0,
    road: 5,
    colors: { blue: { light: '#0000ff', strength: 0 } },
    objects: [
        {
            name: 'pole',
            color: 'blue',
            shapes: [
                {
                    kind: 'line',
                    role: 'edge',
                    points: [
                        [0, 0, 0],
                        [0, 1, 0],
                    ],
                },
            ],
        },
    ],
};

const sizes = {
    watched: [] as Element[],
    change: (): void => undefined,
    disconnect: vi.fn(),
};
const loseContext = vi.fn();
// The screen the window is on.
const screen = {
    asked: [] as string[],
    queries: [] as EventTarget[],
    low: false,
    move: (ratio: number): void => {
        vi.stubGlobal('devicePixelRatio', ratio);
        for (const query of [...screen.queries]) {
            query.dispatchEvent(new Event('change'));
        }
    },
};
const onShown = vi.fn<HologramOptions['onShown']>();
// Whether the picture was there, each time it said so.
const told = (): boolean[] =>
    onShown.mock.calls.map(([scenery]) => scenery !== undefined);
let gl: { getExtension: (name: string) => unknown } | null;
let asked: unknown[];
let browser: FakeBrowser;
let page: { width: number; height: number };
let backdrop: HTMLElement;
let ground: HTMLElement;
let text: HTMLElement;

const layout = (
    element: HTMLElement,
    values: Record<string, () => unknown>,
): void => {
    for (const [name, get] of Object.entries(values)) {
        Object.defineProperty(element, name, { get, configurable: true });
    }
};

beforeEach(() => {
    mocks.contexts.length = 0;
    mocks.loads.length = 0;
    mocks.shots.length = 0;
    mocks.squirrels.length = 0;
    mocks.lines.length = 0;
    mocks.refused = undefined;
    screen.asked = [];
    screen.queries = [];
    screen.low = false;
    vi.stubGlobal('matchMedia', (query: string) => {
        if (query === LOW_PAGE) {
            return {
                get matches(): boolean {
                    return screen.low;
                },
            };
        }
        const target = new EventTarget();
        screen.asked.push(query);
        screen.queries.push(target);
        return target;
    });
    sizes.watched = [];
    vi.clearAllMocks();
    vi.stubGlobal(
        'ResizeObserver',
        class {
            constructor(change: () => void) {
                sizes.change = change;
            }
            observe(element: Element): void {
                sizes.watched.push(element);
            }
            disconnect = sizes.disconnect;
        },
    );
    vi.stubGlobal('devicePixelRatio', 1);
    gl = {
        getExtension: (name): unknown =>
            name === 'WEBGL_lose_context' ? { loseContext } : null,
    };
    asked = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
        (...values: unknown[]) => {
            asked = values;
            return gl as never;
        },
    );
    browser = new FakeBrowser();
    page = { width: 1440, height: 900 };
    const frame = document.createElement('div');
    backdrop = document.createElement('div');
    ground = document.createElement('div');
    text = document.createElement('p');
    layout(backdrop, {
        offsetWidth: () => page.width,
        offsetHeight: () => page.height,
        offsetParent: () => frame,
    });
    layout(ground, { offsetTop: () => page.height - 92 });
    layout(text, {
        offsetLeft: () => 10,
        offsetTop: () => 20,
        offsetWidth: () => 30,
        offsetHeight: () => 40,
        offsetParent: () => frame,
    });
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

const start = (options: Partial<HologramOptions> = {}): Hologram => {
    const hologram = startHologram({
        backdrop,
        ground,
        texts: [text],
        meters: [],
        time: 'night',
        reducedMotion: false,
        onShown,
        scene,
        environment: browser,
        ...options,
    });
    if (!hologram) {
        throw new Error('No hologram.');
    }
    onTestFinished(() => {
        hologram.stop();
    });
    return hologram;
};
const last = (): Shot => {
    const shot = mocks.shots.at(-1);
    if (!shot) {
        throw new Error('Nothing was drawn.');
    }
    return shot;
};
// Runs the loop until it rests, and gives how long that took.
const rest = (): number => {
    const from = browser.time;
    while (browser.pending) {
        browser.frame(browser.time + 50);
    }
    return browser.time - from;
};
const canvas = (): HTMLCanvasElement | null => backdrop.querySelector('canvas');
const drone = (): SVGSVGElement | null => backdrop.querySelector('svg');
const context = (event: 'lost' | 'restored', on = canvas()): Event => {
    const happened = new Event(`webglcontext${event}`, { cancelable: true });
    on?.dispatchEvent(happened);
    return happened;
};

describe('the hologram', () => {
    it('is nothing without WebGL2', () => {
        gl = null;
        expect(
            startHologram({
                backdrop,
                ground,
                texts: [],
                meters: [],
                time: 'day',
                reducedMotion: false,
                onShown,
            }),
        ).toBeUndefined();
        expect(backdrop.children).toHaveLength(0);
        expect(told()).toEqual([]);
    });

    it('puts its canvas and the drone in the backdrop', () => {
        start();
        expect(asked).toEqual([
            'webgl2',
            { antialias: false, powerPreference: 'low-power' },
        ]);
        expect(mocks.contexts).toEqual([gl]);
        expect([...backdrop.children]).toEqual([canvas(), drone()]);
        expect(canvas()?.className).toBe('hologram');
        expect(drone()?.getAttribute('class')).toBe('drone');
    });

    it('shows the house unless it is given another scene', () => {
        start({ scene: undefined });
        sizes.change();
        expect(mocks.loads[0]?.lines.length).toBeGreaterThan(12_000);
    });

    it('gives its places as the page shows them, whatever its size becomes', () => {
        const [pole] = scene.objects;
        const way = [
            [0, -5],
            [0, 0],
        ] as const;
        const rest = { way, spot: [1, 0.5, 0], pose: 'sit' } as const;
        start({
            scene: { ...scene, objects: [{ ...pole, rest } as SceneObject] },
        });
        const [shown] = onShown.mock.lastCall ?? [];

        expect(shown?.names).toEqual(['pole']);
        expect(shown?.place('moon', 70)).toBeUndefined();
        // On a page this big one of his own px is more than one of the page, and the places are in his.
        const scale = shown?.scale ?? 0;
        expect(scale).toBeCloseTo(1.382, 3);
        const before = shown?.place('pole', 70)?.at(0);
        expect((before?.y ?? 0) * scale).toBeCloseTo(808);
        // Twice as tall, half as big for the same place.
        const [big, small] = [70, 140].map(
            (height) => shown?.place('pole', height)?.rest.size ?? 0,
        ) as [number, number];
        expect(small).toBeCloseTo(big / 2);
        page.height = 700;
        const smaller = shown?.scale ?? 0;
        expect(smaller).toBeLessThan(scale);
        expect((shown?.place('pole', 70)?.at(0).y ?? 0) * smaller).toBeCloseTo(
            608,
        );

        const lost = canvas();
        context('lost', lost);
        context('restored', lost);
        expect(onShown).toHaveBeenCalledTimes(3);
        expect(onShown.mock.lastCall?.[0]?.names).toEqual(['pole']);
    });

    it('gives the roofs he can climb onto, worked out again for another size only', () => {
        start();
        const [shown] = onShown.mock.lastCall ?? [];
        const roofs = shown?.roofs;
        expect(roofs?.eye.center).toBeGreaterThan(0);
        expect(roofs?.eye.focal).toBeGreaterThan(0);
        expect(roofs?.all).toEqual([]);
        expect(shown?.roofs).toBe(roofs);

        page.height = 700;
        expect(shown?.roofs?.eye.horizon).not.toBe(roofs?.eye.horizon);
    });

    it('draws the page as it is laid out', () => {
        start();
        sizes.change();
        expect(last()).toMatchObject({
            view: { width: 1440, height: 900, ground: 808 },
            camera: scene.camera,
            look: looks.night,
            reveal: 0,
            calm: false,
            pixels: 1,
        });
        expect(last().quiet.slice(0, 5)).toEqual([10, 20, 30, 40, 0]);
        expect(drone()?.style.width).toBe('150px');
        expect(drone()?.style.transform).toBe(
            'translate(645px, 17px) rotate(0deg)',
        );
    });

    it('reveals the picture, then draws nothing more', () => {
        start();
        browser.frame(170);
        expect(last().reveal).toBeCloseTo(0.1);
        expect(170 + rest()).toBe(1720);
        expect(last().reveal).toBe(1);
        const drawn = mocks.shots.length;
        browser.frame(5000);
        expect(mocks.shots).toHaveLength(drawn);
    });

    it('comes at once, or nearly, under reduced motion', () => {
        const hologram = start({ reducedMotion: true });
        expect(rest()).toBe(350);
        expect(last().calm).toBe(true);
        hologram.turn('day');
        expect(rest()).toBe(50);
        expect(last().look).toEqual(looks.day);
    });

    it('turns its light with the time of day, from where it is', () => {
        const hologram = start();
        rest();
        hologram.turn('day');
        browser.frame(browser.time + 175);
        const quarter = blend(looks.night, looks.day, 0.25);
        expect(last().look).toEqual(quarter);
        hologram.turn('dusk');
        expect(rest()).toBe(700);
        expect(last().look).toEqual(blend(quarter, looks.dusk, 1));
    });

    it('tears its picture and sways its drone after a blast, then rests', () => {
        const hologram = start();
        rest();
        const still = drone()?.style.transform;
        const [x, y] = last().view.lens;
        expect(last().tear[0]).toBe(0);

        // On the left of the lens: the drone goes to the right.
        hologram.disturb({ x: x - 100, y });
        browser.frame(browser.time + 75);
        expect(last().tear[0]).toBeGreaterThan(0.8);
        const thrown = last().view.lens[0] - x;
        expect(thrown).toBeGreaterThan(20);
        expect(last().view.lens[1]).toBeCloseTo(y);
        const [, moved, turned] =
            /translate\(([\d.]+)px, .*rotate\(([\d.]+)deg/.exec(
                drone()?.style.transform ?? '',
            ) ?? [];
        expect(Number(moved)).toBeCloseTo(645 + thrown);
        expect(Number(turned)).toBeCloseTo(thrown * 0.4);

        expect(75 + rest()).toBeGreaterThanOrEqual(900);
        expect(last().tear[0]).toBe(0);
        expect(last().view.lens[0]).toBeCloseTo(x);
        expect(drone()?.style.transform).toBe(still);
        const drawn = mocks.shots.length;
        browser.frame(browser.time + 5000);
        expect(mocks.shots).toHaveLength(drawn);

        hologram.disturb({ x, y: y + 100 });
        browser.frame(browser.time + 75);
        expect(last().view.lens[1]).toBeLessThan(y - 20);
        expect(drone()?.style.transform).toMatch(/^translate\(645px, -/);
    });

    it('stays as it is after a blast under reduced motion', () => {
        const hologram = start({ reducedMotion: true });
        rest();
        const drawn = mocks.shots.length;
        hologram.disturb({ x: 700, y: 300 });
        expect(browser.pending).toBe(false);
        expect(mocks.shots).toHaveLength(drawn);
    });

    it('waits for the tab to show', () => {
        browser.isHidden = true;
        start();
        expect(browser.pending).toBe(false);
        browser.changeVisibility(false);
        expect(browser.pending).toBe(true);
    });

    it('draws again when the page or its text changes size, at rest too', () => {
        start();
        expect(sizes.watched).toEqual([backdrop, text]);
        rest();
        page = { width: 1024, height: 700 };
        sizes.change();
        expect(last().view).toMatchObject({ width: 1024, height: 700 });
        expect(browser.pending).toBe(false);
        expect([canvas()?.width, canvas()?.height]).toEqual([1024, 700]);
    });

    it('builds the picture again for another kind of page only', () => {
        start();
        sizes.change();
        page = { width: 1400, height: 900 };
        sizes.change();
        expect(mocks.loads).toHaveLength(1);
        page = { width: 375, height: 812 };
        sizes.change();
        expect(mocks.loads).toHaveLength(2);
        // The same density as the phone, but wide.
        page = { width: 900, height: 450 };
        sizes.change();
        expect(mocks.loads).toHaveLength(3);
    });

    it.each([
        ['as sharp as the screen', 1.5, 1000, 800, 1500, 1200],
        ['twice as sharp as the page at most', 3, 375, 812, 750, 1624],
        ['no larger than a 4K screen', 2, 3840, 2160, 3840, 2160],
    ])('draws %s', (_what, ratio, width, height, wide, high) => {
        vi.stubGlobal('devicePixelRatio', ratio);
        page = { width, height };
        start();
        sizes.change();
        expect([canvas()?.width, canvas()?.height]).toEqual([wide, high]);
        expect(last().pixels).toBeCloseTo(wide / width);
    });

    it('draws again, once, each time the window comes to another screen', () => {
        const hologram = start();
        rest();
        const drawn = mocks.shots.length;
        screen.move(2);
        expect(canvas()?.width).toBe(2880);
        screen.move(1.5);
        expect(canvas()?.width).toBe(2160);
        expect(mocks.shots).toHaveLength(drawn + 2);
        expect(browser.pending).toBe(false);
        expect(screen.asked).toEqual([
            '(resolution: 1dppx)',
            '(resolution: 2dppx)',
            '(resolution: 1.5dppx)',
        ]);

        hologram.stop();
        screen.move(1);
        expect(mocks.shots).toHaveLength(drawn + 2);
    });

    it('frames a low page as one, clear of its notch, once the device is turned', () => {
        const root = document.documentElement;
        root.style.setProperty('--safe-left', '47px');
        onTestFinished(() => {
            root.removeAttribute('style');
        });
        page = { width: 844, height: 390 };
        start();
        sizes.change();
        expect(last().view.drone.x).toBe(844 - 69);

        screen.low = true;
        sizes.change();
        expect(last().view.drone.x).toBeCloseTo(47 + 270.08);
    });

    it('is drawn again where the page has it, though the page keeps its size', () => {
        const root = document.documentElement;
        root.style.setProperty('--safe-left', '47px');
        onTestFinished(() => {
            root.removeAttribute('style');
        });
        page = { width: 844, height: 390 };
        screen.low = true;
        const hologram = start();
        sizes.change();
        const { x } = last().view.drone;

        root.style.setProperty('--safe-left', '0px');
        hologram.place();

        expect(last().view.drone.x).toBeLessThan(x);
    });

    it('sets the size of the canvas only when it changes, as that clears it', () => {
        const width = vi.spyOn(HTMLCanvasElement.prototype, 'width', 'set');
        start();
        sizes.change();
        sizes.change();
        expect(width).toHaveBeenCalledTimes(1);
        page = { width: 1440, height: 901 };
        sizes.change();
        expect(width).toHaveBeenCalledTimes(2);
        page = { width: 1441, height: 901 };
        sizes.change();
        expect(width).toHaveBeenCalledTimes(3);
    });

    it('leaves the page when the context is lost, and comes back with it', () => {
        start();
        rest();
        const lost = canvas();
        expect(told()).toEqual([true]);
        const event = context('lost');
        expect(event.defaultPrevented).toBe(true);
        expect(told()).toEqual([true, false]);
        expect(backdrop.children).toHaveLength(0);
        const drawn = mocks.shots.length;
        sizes.change();
        expect(mocks.shots).toHaveLength(drawn);

        context('restored', lost);
        expect(told()).toEqual([true, false, true]);
        expect([...backdrop.children]).toEqual([lost, drone()]);
        expect(mocks.contexts).toEqual([gl, gl]);
        browser.frame(browser.time + 170);
        expect(last().reveal).toBeCloseTo(0.1);
        expect(mocks.loads).toHaveLength(2);
        rest();
        expect(last().reveal).toBe(1);
    });

    it('forgets a blast from before or while the context was lost', () => {
        const hologram = start();
        rest();
        const lost = canvas();
        const at = { x: 700, y: 300 };
        hologram.disturb(at);
        context('lost');
        browser.frame(browser.time + 16);
        hologram.disturb(at);
        expect(browser.pending).toBe(false);

        context('restored', lost);
        browser.frame(browser.time + 16);
        expect(last().tear[0]).toBe(0);
        expect(drone()?.style.transform).toMatch(/rotate\(0deg\)$/);

        // Not kept for later either, a minute after.
        context('lost');
        hologram.disturb(at);
        browser.time += 60_000;
        context('restored', lost);
        browser.frame(browser.time + 16);
        expect(last().tear[0]).toBe(0);
    });

    it('says so and stays away when the shaders are refused the second time', () => {
        const warn = vi.spyOn(console, 'warn').mockReturnValue(undefined);
        start();
        const lost = canvas();
        context('lost');
        mocks.refused = new Error('Shader: no');
        context('restored', lost);
        expect(warn).toHaveBeenCalledWith(mocks.refused);
        expect(backdrop.children).toHaveLength(0);
        expect(told()).toEqual([true, false]);
    });

    it('gives the context back when the shaders are refused', () => {
        mocks.refused = new Error('Shader: no');
        expect(() => start()).toThrow(mocks.refused);
        expect(loseContext).toHaveBeenCalledTimes(1);
        expect(backdrop.children).toHaveLength(0);
        expect(told()).toEqual([]);
    });

    it('rests when the context is lost while the picture arrives', () => {
        start();
        browser.frame(100);
        context('lost');
        browser.frame(150);
        expect(browser.pending).toBe(false);
    });

    it('has nothing more to say when it stops while the context is lost', () => {
        const hologram = start();
        context('lost');
        hologram.stop();
        expect(told()).toEqual([true, false]);
    });

    it('leaves nothing behind when it stops', () => {
        const hologram = start();
        const gone = canvas();
        hologram.stop();
        expect(told()).toEqual([true, false]);
        expect(backdrop.children).toHaveLength(0);
        expect(browser.pending).toBe(false);
        expect(browser.watching).toBe(false);
        expect(sizes.disconnect).toHaveBeenCalledTimes(1);
        expect(loseContext).toHaveBeenCalledTimes(1);
        // The loss it asked for is not one to come back from.
        expect(context('lost', gone).defaultPrevented).toBe(false);
        context('restored', gone);
        expect(backdrop.children).toHaveLength(0);
    });

    it('stops without the extension that gives the context back', () => {
        gl = { getExtension: (): unknown => null };
        const hologram = start();
        expect(() => {
            hologram.stop();
        }).not.toThrow();
    });
});

describe('what the page has in the picture', () => {
    let board: HTMLElement;
    let box: { x: number; y: number; width: number; height: number };
    const wired: Scene = {
        ...scene,
        meters: {
            color: 'blue',
            material: 'enamel',
            z: 2,
            deep: 1,
            lid: { high: 6, over: 3 },
        },
        line: {
            object: 'pole',
            glow: 'blue',
            core: 'blue',
            birds: { body: 'blue', back: 'blue', throat: 'blue' },
            seats: [0],
            perches: [],
            beyond: [],
        },
    };
    const hang = (
        options: Partial<HologramOptions> = {},
    ): [Hologram, FakeLine] => {
        const hologram = start({
            scene: wired,
            board,
            meters: [...board.querySelectorAll('i')],
            ...options,
        });
        const [line] = mocks.lines;
        if (!line) {
            throw new Error('No line.');
        }
        return [hologram, line];
    };
    beforeEach(() => {
        board = document.createElement('section');
        board.innerHTML =
            '<button data-birds></button><p data-figure="bombs"></p><i data-meter="electricity"></i><i data-meter="water"></i>';
        box = { x: 900, y: 750, width: 60, height: 58 };
        // The second is 10 px taller.
        for (const [i, meter] of board
            .querySelectorAll<HTMLElement>('i')
            .entries()) {
            const up = i * 10;
            layout(meter, {
                offsetLeft: () => box.x,
                offsetTop: () => box.y - up,
                offsetWidth: () => box.width,
                offsetHeight: () => box.height,
                offsetParent: () => backdrop.offsetParent,
            });
        }
    });

    it('has the boxes in front of who is behind them, where the page has them now', () => {
        const hologram = start({
            scene: wired,
            board,
            meters: [...board.querySelectorAll('i')],
        });
        const [shown] = onShown.mock.lastCall ?? [];
        const right = (): number =>
            Math.max(...(shown?.hiddenAt(5000)[0] ?? []).map(({ x }) => x));
        const before = right();
        box.x -= 100;
        expect(right()).toBe(before);
        hologram.place();
        expect(right()).toBeLessThan(before - 50);
    });

    it('draws a box around each place, again when one moves only', () => {
        start({ scene: wired });
        sizes.change();
        const without = mocks.loads[0]?.lines.length ?? 0;
        mocks.loads.length = 0;

        hang();
        const [low, tall] = board.querySelectorAll('i');
        expect(sizes.watched.slice(-4)).toEqual([backdrop, text, low, tall]);
        sizes.change();
        sizes.change();
        expect(mocks.loads).toHaveLength(1);
        const [drawn] = mocks.loads;
        expect(drawn?.lines.length).toBeGreaterThan(without);
        // The scene comes first, as it was.
        expect(drawn?.lines[0]).toBe(0);

        box.width = 80;
        sizes.change();
        expect(mocks.loads).toHaveLength(2);
        expect(mocks.loads[1]?.lines.length).toBe(drawn?.lines.length);
        expect(mocks.loads[1]?.lines).not.toEqual(drawn?.lines);
        // The scene itself is only worked out for another kind of page.
        const scenes = (): number =>
            vi
                .mocked(project)
                .mock.calls.filter(([{ objects }]) => objects === wired.objects)
                .length;
        expect(scenes()).toBe(2);
        page = { width: 375, height: 812 };
        sizes.change();
        expect(scenes()).toBe(3);
    });

    it('gives the line what it needs of the page', () => {
        const random = (): number => 0.3;
        const [, { options }] = hang({ random });
        expect(options).toMatchObject({
            scene: wired,
            line: wired.line,
            canvas: canvas(),
            figures: [board.querySelector('p')],
            words: board.querySelector('button'),
            reducedMotion: false,
            random,
            environment: browser,
        });
        expect(options.view()).toMatchObject({ width: 1440, height: 900 });
        expect(options.quiet().slice(0, 5)).toEqual([10, 20, 30, 40, 0]);
        expect(options.meters()).toEqual([
            { left: 900, top: 750, right: 960, bottom: 808 },
            { left: 900, top: 740, right: 960, bottom: 798 },
        ]);
        expect(options.visitor()).toBeUndefined();
        const role = { left: 10, top: 20, right: 40, bottom: 60, opens: 0 };
        expect(options.page()).toEqual([role]);
    });

    it('tells the line where someone is in the scene', () => {
        const visitor = (): { x: number; y: number } => ({ x: 3, y: 4 });
        const [, { options }] = hang({ visitor });
        expect(options.visitor()).toEqual({ x: 3, y: 4 });
    });

    it('tells the line where the cards are, and how much wider they open', () => {
        const cards = document.createElement('nav');
        cards.dataset.clear = '7';
        layout(cards, { offsetParent: () => null });
        vi.spyOn(cards, 'getBoundingClientRect').mockReturnValue(
            new DOMRect(100, 200, 30, 40),
        );
        const [, { options }] = hang({ texts: [], clear: [cards] });
        expect(options.page()).toEqual([
            { left: 100, top: 200, right: 130, bottom: 240, opens: 7 },
        ]);
    });

    it('has a line without the page’s board, with dice of its own', () => {
        const [, { options }] = hang({
            board: undefined,
            meters: [],
            reducedMotion: true,
        });
        expect(options.figures).toEqual([]);
        expect(options.words).toBeUndefined();
        expect(options.meters()).toEqual([]);
        expect(options.random).toBe(Math.random);
        expect(options.reducedMotion).toBe(true);
    });

    it('is nothing in a scene without a line', () => {
        const hologram = start({ board });
        expect(mocks.lines).toHaveLength(0);
        expect(() => {
            rest();
            hologram.jolt('box');
            hologram.gather(3);
            hologram.place();
        }).not.toThrow();
    });

    it('tells the line once the picture is whole, each time it comes', () => {
        const [, line] = hang();
        browser.pass(1690);
        expect(line.arrive).not.toHaveBeenCalled();
        browser.pass(30);
        expect(line.arrive).toHaveBeenCalledTimes(1);

        const lost = canvas();
        context('lost', lost);
        expect(line.vanish).toHaveBeenCalledTimes(1);
        context('restored', lost);
        browser.pass(1800);
        expect(line.arrive).toHaveBeenCalledTimes(2);
    });

    it('tells it nothing of a picture that is lost on its way', () => {
        const [, line] = hang();
        browser.pass(800);
        const lost = canvas();
        context('lost', lost);
        browser.pass(3000);
        expect(line.arrive).not.toHaveBeenCalled();

        context('restored', lost);
        browser.pass(1690);
        expect(line.arrive).not.toHaveBeenCalled();
        browser.pass(30);
        expect(line.arrive).toHaveBeenCalledTimes(1);
    });

    it('tells it as soon under reduced motion', () => {
        const [, line] = hang({ reducedMotion: true });
        browser.pass(370);
        expect(line.arrive).toHaveBeenCalledTimes(1);
    });

    it('passes on the jolts and the visitors, places the line with the page, and stops it', () => {
        const [hologram, line] = hang();
        hologram.jolt('edge', ['bombs']);
        expect(line.jolt.mock.calls).toEqual([['edge', ['bombs']]]);
        hologram.gather(null);
        hologram.gather(3);
        expect(line.gather.mock.calls).toEqual([[null], [3]]);
        hologram.place();
        expect(line.place).toHaveBeenCalledTimes(1);
        sizes.change();
        expect(line.place).toHaveBeenCalledTimes(2);
        hologram.stop();
        expect(line.stop).toHaveBeenCalledTimes(1);
    });

    it('dims with the picture as it tears', () => {
        const lights = (): number[] =>
            [backdrop, board].map(({ style }) =>
                Number(style.getPropertyValue('--light')),
            );
        const [hologram, line] = hang();
        rest();
        expect(lights()).toEqual([1, 1]);
        expect(line.scare).not.toHaveBeenCalled();
        hologram.disturb({ x: 700, y: 300 });
        expect(line.scare).toHaveBeenCalledTimes(1);
        browser.frame(browser.time + 75);
        const torn = 1 - 0.6 * last().tear[0];
        expect(torn).toBeLessThan(0.6);
        for (const light of lights()) {
            expect(light).toBeCloseTo(torn);
        }
        rest();
        expect(lights()).toEqual([1, 1]);
    });
});

describe('the squirrel of the scene', () => {
    const habitat: Habitat = {
        coat: 'blue',
        belly: 'blue',
        tall: 1,
        covers: [],
        runs: [{ name: 'run', path: [{ at: [0, 0, 0] }, { at: [1, 0, 0] }] }],
    };
    const lively = { ...scene, life: { squirrel: habitat } };
    const bring = (
        options: Partial<HologramOptions> = {},
    ): [Hologram, FakeSquirrel] => {
        const hologram = start({ scene: lively, ...options });
        const [squirrel] = mocks.squirrels;
        if (!squirrel) {
            throw new Error('No squirrel.');
        }
        return [hologram, squirrel];
    };

    it('lives in the house', () => {
        start({ scene: undefined });
        expect(mocks.squirrels).toHaveLength(1);
    });

    it('is not there without a place to live, or under reduced motion', () => {
        const hologram = start();
        start({ scene: lively, reducedMotion: true });
        expect(mocks.squirrels).toHaveLength(0);
        expect(() => {
            hologram.turn('day');
            hologram.callSquirrel();
            hologram.visited(true);
            hologram.disturb({ x: 0, y: 0 });
        }).not.toThrow();
    });

    it('is told of the scene, the page and the dice', () => {
        const random = (): number => 0.3;
        const onSquirrel = vi.fn();
        const occupied = (): boolean => true;
        const [hologram, { options }] = bring({
            random,
            onSquirrel,
            occupied,
        });
        expect(options.occupied()).toBe(true);
        sizes.change();
        expect(options).toMatchObject({
            scene: lively,
            habitat,
            canvas: canvas(),
            random,
            environment: browser,
        });
        expect(options.view()).toEqual(last().view);
        expect(options.quiet().slice(0, 4)).toEqual([10, 20, 30, 40]);
        rest();
        expect(options.tear()).toBe(0);
        hologram.disturb({ x: 0, y: 0 });
        browser.frame(browser.time + 50);
        expect(options.tear()).toBeGreaterThan(0);
        options.onSeen({ x: 1, y: 2 });
        expect(onSquirrel).toHaveBeenCalledExactlyOnceWith({ x: 1, y: 2 });
    });

    it('goes by real dice, and is seen by nobody, when nothing is said of it', () => {
        const [, { options }] = bring();
        expect(options.random).toBe(Math.random);
        expect(options.occupied()).toBe(false);
        expect(() => {
            options.onSeen({ x: 1, y: 2 });
        }).not.toThrow();
    });

    it('sleeps at night', () => {
        const [hologram, squirrel] = bring({ time: 'night' });
        expect(squirrel.asleep).toBe(true);
        hologram.turn('dusk');
        expect(squirrel.asleep).toBe(false);
        hologram.turn('night');
        expect(squirrel.asleep).toBe(true);
        mocks.squirrels.length = 0;
        expect(bring({ time: 'day' })[1].asleep).toBe(false);
    });

    it('comes when it is called, and minds bombs and visitors', () => {
        const [hologram, squirrel] = bring();
        hologram.callSquirrel('run');
        expect(squirrel.come).toHaveBeenCalledExactlyOnceWith('run');
        hologram.disturb({ x: 0, y: 0 });
        expect(squirrel.scare).toHaveBeenCalledTimes(1);
        hologram.visited(true);
        expect(squirrel.shy).toBe(true);
        hologram.visited(false);
        expect(squirrel.shy).toBe(false);
    });

    it('is gone when the page takes another size, and with the picture', () => {
        const [hologram, squirrel] = bring();
        sizes.change();
        expect(squirrel.vanish).toHaveBeenCalledTimes(1);
        hologram.place();
        expect(squirrel.vanish).toHaveBeenCalledTimes(2);
        context('lost');
        expect(squirrel.vanish).toHaveBeenCalledTimes(3);
        expect(squirrel.stop).not.toHaveBeenCalled();
        hologram.stop();
        expect(squirrel.stop).toHaveBeenCalledTimes(1);
    });
});
