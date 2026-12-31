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
import beam from '../../../../../assets/game/hologram/shaders/beam.frag.glsl?raw';
import dotsFrag from '../../../../../assets/game/hologram/shaders/dots.frag.glsl?raw';
import dotsVert from '../../../../../assets/game/hologram/shaders/dots.vert.glsl?raw';
import hullFrag from '../../../../../assets/game/hologram/shaders/hull.frag.glsl?raw';
import hullVert from '../../../../../assets/game/hologram/shaders/hull.vert.glsl?raw';
import light from '../../../../../assets/game/hologram/shaders/light.glsl?raw';
import linesFrag from '../../../../../assets/game/hologram/shaders/lines.frag.glsl?raw';
import linesVert from '../../../../../assets/game/hologram/shaders/lines.vert.glsl?raw';
import place from '../../../../../assets/game/hologram/shaders/place.glsl?raw';
import type { LineOptions } from '../../../../../assets/game/hologram/line/line';
import {
    startStill,
    type Still,
    type StillOptions,
} from '../../../../../assets/game/hologram/still/still';
import { looks } from '../../../../../assets/game/projection/looks';
import { paint } from '../../../../../assets/game/projection/pixels/paint';
import {
    project,
    projecting,
} from '../../../../../assets/game/projection/project';
import type { Scene } from '../../../../../assets/game/projection/scene';
import { FakeBrowser } from '../../frame/fake_environment';
import { written } from '../shaders';
import {
    layout,
    screens,
    sizes,
    stubScreens,
    stubSizes,
    WIRED,
} from '../stage';

interface FakeLine {
    options: LineOptions;
    place: Mock;
    arrive: Mock;
    gather: Mock;
    jolt: Mock;
    stop: Mock;
}
const mocks = vi.hoisted(() => ({ lines: [] as unknown[] }));
vi.mock('../../../../../assets/game/hologram/line/line', () => ({
    PowerLine: class implements FakeLine {
        place = vi.fn();
        arrive = vi.fn();
        gather = vi.fn();
        jolt = vi.fn();
        stop = vi.fn();
        constructor(readonly options: LineOptions) {
            mocks.lines.push(this);
        }
    },
}));
// The real ones: this counts their calls.
vi.mock('../../../../../assets/game/projection/pixels/paint', { spy: true });
vi.mock('../../../../../assets/game/projection/project', { spy: true });

const onShown = vi.fn<StillOptions['onShown']>();
const putImageData = vi.fn<(image: unknown, x: number, y: number) => void>();
let browser: FakeBrowser;
let page: { width: number; height: number };
let backdrop: HTMLElement;
let ground: HTMLElement;
let text: HTMLElement;
let top: number;

// A post and a line at its top.
const start = (options: Partial<StillOptions> = {}): Still => {
    const still = startStill({
        backdrop,
        ground,
        texts: [text],
        meters: [],
        time: 'dusk',
        onShown,
        scene: WIRED,
        environment: browser,
        ...options,
    });
    if (!still) {
        throw new Error('No picture.');
    }
    onTestFinished(() => {
        still.stop();
    });
    // The browser says so once at first.
    sizes.change();
    return still;
};
const line = (): FakeLine => mocks.lines.at(-1) as FakeLine;
const settle = (): void => {
    browser.pass(1000);
};
const canvas = (): HTMLCanvasElement | null => backdrop.querySelector('canvas');
const last = (): Parameters<typeof paint> => {
    const call = vi.mocked(paint).mock.lastCall;
    if (!call) {
        throw new Error('Nothing was painted.');
    }
    return call;
};

beforeEach(() => {
    vi.clearAllMocks();
    mocks.lines.length = 0;
    stubScreens();
    vi.stubGlobal(
        'ImageData',
        class {
            constructor(
                readonly data: Uint8ClampedArray,
                readonly width: number,
                readonly height: number,
            ) {}
        },
    );
    stubSizes();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
        (kind: string) => (kind === '2d' ? { putImageData } : null) as never,
    );
    browser = new FakeBrowser();
    page = { width: 160, height: 120 };
    top = 20;
    const frame = document.createElement('div');
    [backdrop, ground, text] = ['div', 'div', 'p'].map((name) =>
        document.createElement(name),
    ) as [HTMLElement, HTMLElement, HTMLElement];
    layout(backdrop, {
        offsetWidth: () => page.width,
        offsetHeight: () => page.height,
        offsetParent: () => frame,
    });
    layout(ground, { offsetTop: () => page.height - 20 });
    layout(text, {
        offsetLeft: () => 10,
        offsetTop: () => top,
        offsetWidth: () => 30,
        offsetHeight: () => 40,
        offsetParent: () => frame,
    });
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('the still picture', () => {
    it('is nothing where the browser gives no pen', () => {
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
            null,
        );
        expect(
            startStill({
                backdrop,
                ground,
                texts: [],
                meters: [],
                time: 'day',
                onShown,
            }),
        ).toBeUndefined();
    });

    it('comes whole, once it is painted, with its drone', () => {
        start();
        expect(backdrop.children).toHaveLength(0);
        browser.fireTimeout();
        settle();
        const drone = backdrop.querySelector('svg');
        expect([...backdrop.children]).toEqual([canvas(), drone]);
        expect(canvas()?.className).toBe('still');
        expect(drone?.style.transform).toContain('rotate(0deg)');
        expect(drone?.style.width).toMatch(/^\d+(\.\d+)?px$/u);
        expect([canvas()?.width, canvas()?.height]).toEqual([160, 100]);
        expect(canvas()?.style.width).toBe('160px');
        expect(canvas()?.style.height).toBe('100px');
        expect(putImageData).toHaveBeenCalledTimes(1);
        const [image, x, y] = putImageData.mock.lastCall ?? [];
        expect([x, y]).toEqual([0, 0]);
        expect(image).toMatchObject({ width: 160, height: 100 });
        const { data } = image as { data: Uint8ClampedArray };
        expect(data.some((value) => value > 100)).toBe(true);
    });

    it('is the scene in the light of the hour, with its boxes, as the hologram has it', () => {
        const meter = document.createElement('i');
        layout(meter, {
            offsetLeft: () => 100,
            offsetTop: () => 80,
            offsetWidth: () => 20,
            offsetHeight: () => 20,
            offsetParent: () => backdrop.offsetParent,
        });
        start({ meters: [meter] });
        settle();
        const [pictures, setting] = last();
        expect(setting.look).toBe(looks.dusk);
        expect(setting.camera).toBe(WIRED.camera);
        expect(setting.quiet.slice(0, 5)).toEqual([10, 20, 30, 40, 0]);
        expect(setting.view).toMatchObject({ width: 160, ground: 100 });
        const [post, boxes] = pictures;
        expect(pictures).toHaveLength(2);
        expect(post?.lines.length).toBe(12);
        expect(boxes?.lines.length).toBeGreaterThan(12);
    });

    it('is as sharp as the screen, up to twice and to the pixels of a desktop', () => {
        const sharpness = (
            ratio: number,
            width = 160,
            height = 120,
        ): number => {
            vi.stubGlobal('devicePixelRatio', ratio);
            page = { width, height };
            // Only what is asked for matters here.
            vi.mocked(paint).mockImplementationOnce(function* () {
                yield;
                throw new Error('Enough.');
            });
            start();
            expect(settle).toThrow('Enough.');
            return last()[1].pixels;
        };
        expect([1, 1.5, 3].map((ratio) => sharpness(ratio))).toEqual([
            1, 1.5, 2,
        ]);
        expect(sharpness(2, 1920, 1100)).toBe(1);
        expect(sharpness(2, 1280, 830)).toBeCloseTo(1.414, 3);
        expect(sharpness(1, 3840, 2180)).toBe(0.5);
    });

    it('is painted again for another size, once that is over', () => {
        start();
        settle();
        page.width = 200;
        sizes.change();
        browser.pass(100);
        page.width = 180;
        sizes.change();
        browser.pass(150);
        expect(paint).toHaveBeenCalledTimes(1);
        expect(canvas()?.width).toBe(160);
        browser.pass(500);
        expect(paint).toHaveBeenCalledTimes(2);
        expect(canvas()?.width).toBe(180);
        expect(putImageData).toHaveBeenCalledTimes(2);
        // It is there already: it only says so once.
        expect(onShown).toHaveBeenCalledTimes(1);
        expect(line().arrive).toHaveBeenCalledTimes(1);
        expect(backdrop.children).toHaveLength(2);
    });

    it('is painted at once at first, whatever changes on the way', () => {
        start();
        expect(
            [...browser.timeouts.values()].map(({ delay }) => delay),
        ).toEqual([0]);
        page.width = 200;
        sizes.change();
        expect(
            [...browser.timeouts.values()].map(({ delay }) => delay),
        ).toEqual([0]);
        settle();
        expect(putImageData).toHaveBeenCalledTimes(1);
        expect(canvas()?.width).toBe(200);
    });

    it('is left as it is while nothing changes', () => {
        const still = start();
        settle();
        sizes.change();
        still.place();
        still.turn('dusk');
        expect(browser.timeouts.size).toBe(0);
        settle();
        expect(paint).toHaveBeenCalledTimes(1);
    });

    it('is painted again when its text moves, the hour changes or the window goes to another screen', () => {
        const still = start();
        settle();
        top = 30;
        still.place();
        settle();
        expect(last()[1].quiet[1]).toBe(30);
        still.turn('night');
        settle();
        expect(last()[1].look).toBe(looks.night);
        screens.move(2);
        settle();
        expect(canvas()?.width).toBe(320);
        expect(canvas()?.style.width).toBe('160px');
        expect(canvas()?.style.height).toBe('100px');
        expect(paint).toHaveBeenCalledTimes(4);
        // The scene itself is only worked out for another kind of page.
        expect(projecting).toHaveBeenCalledTimes(1);
        expect(project).toHaveBeenCalledTimes(4);
        page = { width: 1000, height: 620 };
        still.place();
        settle();
        expect(projecting).toHaveBeenCalledTimes(2);
        still.stop();
        screens.move(1);
        expect(browser.timeouts.size).toBe(0);
    });

    it('draws each object of the scene in a piece of its own', () => {
        const [post] = WIRED.objects;
        const objects = [post, { ...post, name: 'other' }] as Scene['objects'];
        start({ scene: { ...WIRED, objects } });
        settle();
        expect(
            vi
                .mocked(projecting)
                .mock.calls.map(([{ objects: drawn }]) =>
                    drawn.map(({ name }) => name),
                ),
        ).toEqual([['pole'], ['other']]);
        expect(last()[0]).toHaveLength(3);
    });

    it('tells the page and the line once it shows', () => {
        const still = start();
        expect(onShown).not.toHaveBeenCalled();
        expect(line().arrive).not.toHaveBeenCalled();
        settle();
        const [scenery] = onShown.mock.lastCall ?? [];
        expect(scenery?.names).toEqual([]);
        expect(scenery?.roofs?.all).toEqual([]);
        expect(line().arrive).toHaveBeenCalledTimes(1);
        still.stop();
        expect(onShown.mock.calls).toHaveLength(2);
        expect(onShown.mock.lastCall).toEqual([undefined]);
    });

    it('has the garden follow the page', () => {
        const meter = document.createElement('i');
        let left = 100;
        layout(meter, {
            offsetLeft: () => left,
            offsetTop: () => 80,
            offsetWidth: () => 20,
            offsetHeight: () => 20,
            offsetParent: () => backdrop.offsetParent,
        });
        const still = start({ meters: [meter] });
        settle();
        const [scenery] = onShown.mock.lastCall ?? [];
        const right = (): number =>
            Math.max(...(scenery?.hiddenAt(5000)[0] ?? []).map(({ x }) => x));
        const before = right();
        left = 60;
        still.place();
        expect(right()).toBeLessThan(before - 20);
    });

    it('has a line whose current rests, and passes on what it is told', () => {
        const still = start();
        const { options, jolt, gather, place, stop } = line();
        expect(options.reducedMotion).toBe(true);
        expect(options.canvas.className).toBe('still');
        still.jolt('edge', ['bombs']);
        expect(jolt.mock.calls).toEqual([['edge', ['bombs']]]);
        still.gather(4);
        expect(gather.mock.calls).toEqual([[4]]);
        const placed = place.mock.calls.length;
        still.place();
        expect(place).toHaveBeenCalledTimes(placed + 1);
        still.stop();
        expect(stop).toHaveBeenCalledTimes(1);
    });

    it('goes without a line', () => {
        const { camera, floor, road, colors, objects } = WIRED;
        const scene = { camera, floor, road, colors, objects };
        const still = start({ scene });
        settle();
        expect(() => {
            still.jolt('box');
            still.gather(3);
            still.place();
            still.stop();
        }).not.toThrow();
        expect(mocks.lines).toHaveLength(0);
    });

    it('leaves nothing behind when it stops', () => {
        const still = start();
        settle();
        still.stop();
        expect(backdrop.children).toHaveLength(0);
        expect(sizes.disconnect).toHaveBeenCalledTimes(1);
        onShown.mockClear();

        // Nor when it stops on its way.
        const early = start();
        early.stop();
        settle();
        expect(backdrop.children).toHaveLength(0);
        expect(onShown).not.toHaveBeenCalled();
    });
});

const printOf = (glsl: string): string => {
    const statements = written(glsl.replace(/\/\/.*$/gmu, ''));
    let sum = 0;
    for (const letter of statements) {
        sum = (Math.imul(sum, 31) + letter.charCodeAt(0)) | 0;
    }
    return (sum >>> 0).toString(16);
};

// The painting makes the same picture as the shaders, statement by statement. One that changes here changes the
// module beside it too: compare the two pictures (docs/hologram.md), then update its print.
it.each([
    ['ink', { light }],
    ['lens', { place, hullVert }],
    ['surfaces', { hullFrag }],
    ['strokes', { linesVert, linesFrag }],
    ['grains', { dotsVert, dotsFrag }],
    ['beam', { beam }],
])('paints %s as its shaders do', (_, shaders) => {
    expect(Object.values(shaders).map(printOf)).toMatchSnapshot();
});
