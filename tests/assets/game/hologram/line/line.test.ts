import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    onTestFinished,
    vi,
} from 'vitest';
import {
    PowerLine,
    type LineOptions,
} from '../../../../../assets/game/hologram/line/line';
import { tint } from '../../../../../assets/game/hologram/squirrel/pencil';
import { FakeBrowser } from '../../frame/fake_environment';
import { FakePen, type Drawn } from '../squirrel/fake_pen';
import { line, lineScene, lineView } from './line_scene';

let pen: FakePen | null;
let browser: FakeBrowser;
let backdrop: HTMLElement;
let canvas: HTMLCanvasElement;
let figures: HTMLElement[];

beforeEach(() => {
    vi.stubGlobal('devicePixelRatio', 1);
    pen = new FakePen();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
        () => pen as never,
    );
    browser = new FakeBrowser();
    backdrop = document.createElement('div');
    canvas = document.createElement('canvas');
    backdrop.append(canvas, document.createElement('svg'));
    figures = ['bombs', 'throws'].map((name) => {
        const figure = document.createElement('p');
        figure.dataset.figure = name;
        return figure;
    });
});
afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

const hang = (options: Partial<LineOptions> = {}): PowerLine => {
    const hung = new PowerLine({
        scene: lineScene,
        line,
        canvas,
        figures,
        view: lineView,
        quiet: (): number[] => [],
        foot: (): number => Infinity,
        reducedMotion: false,
        random: (): number => 0,
        environment: browser,
        ...options,
    });
    onTestFinished(() => {
        hung.stop();
    });
    return hung;
};
const sheet = (): HTMLCanvasElement | null =>
    backdrop.querySelector('.power-line');
const shown = (): boolean[] =>
    figures.map(({ dataset }) => dataset.shown === 'true');
const pass = (ms: number): void => {
    browser.pass(ms);
};
// What the last frame drew.
const drawn = (): Drawn[] => {
    const log = pen?.log ?? [];
    return log.slice(log.findLastIndex(({ does }) => does === 'clear') + 1);
};
// Where the head of the jolt is, on the canvas.
const head = (): unknown => drawn().at(-1)?.path?.at(-1)?.slice(1);

describe('the power line', () => {
    it('has nothing to draw at rest', () => {
        hang();
        expect(browser.pending).toBe(false);
        expect(sheet()).toBeNull();
        expect(shown()).toEqual([false, false]);
        expect(pen?.log).toEqual([]);
    });

    it('places the figures of the page on its wire', () => {
        hang();
        expect(figures.map(({ style }) => style.transform)).toEqual([
            'translate(83px, 300px) translate(-50%, -100%)',
            'translate(233px, 300px) translate(-50%, -100%)',
        ]);
    });

    it('draws a jolt right over the picture, for nobody to be told', () => {
        const hung = hang();
        const put = vi.spyOn(canvas, 'after');
        hung.jolt('box');
        pass(60);
        expect(put).toHaveBeenCalledTimes(1);
        const element = sheet();
        expect(canvas.nextElementSibling).toBe(element);
        expect(element?.ariaHidden).toBe('true');
        // From over the wire down to the foot of the pole.
        expect([element?.width, element?.height]).toEqual([1000, 324]);
        expect(element?.style.width).toBe('1000px');
        expect(element?.style.height).toBe('324px');
        expect(element?.style.transform).toBe('translateY(288px)');
        expect(pen?.log[0]).toEqual({ does: 'clear', box: [0, 0, 1000, 324] });
    });

    it('runs it up the pole, then along the wire, and takes its canvas away after', () => {
        const hung = hang();
        hung.jolt('box');
        pass(100);
        expect(head()).toMatchObject([900, expect.any(Number)]);
        pass(400);
        const [x, y] = head() as [number, number];
        expect(x).toBeGreaterThan(500);
        expect(x).toBeLessThan(700);
        expect(y).toBe(12);
        expect(drawn().map(({ ink }) => ink)).toContain(tint('#ffcc00', 0.9));
        expect(drawn().at(-1)?.ink).toBe(tint('#ffffff', 0.9));

        pass(800);
        expect(sheet()).toBeNull();
        pass(4000);
        expect(browser.pending).toBe(false);
    });

    it('runs one from the edge of the page the other way', () => {
        hang().jolt('edge');
        pass(200);
        const [x] = head() as [number];
        expect(x).toBeGreaterThan(100);
        expect(x).toBeLessThan(300);
    });

    it('shows the figures that stand past the end of the wire, from either side', () => {
        const hung = hang({ view: () => lineView({ center: 1700 }) });
        hung.jolt('edge');
        pass(20);
        expect(shown()).toEqual([true, false]);
        pass(1000);
        expect(shown()).toEqual([true, true]);
    });

    it('is white for a color that the scene does not have', () => {
        const colors = {};
        hang({ scene: { ...lineScene, colors } }).jolt('box');
        pass(200);
        expect(new Set(drawn().map(({ ink }) => ink))).toEqual(
            new Set([tint('#ffffff', 0.9)]),
        );
    });

    it('shows each figure as the jolt passes, for three seconds', () => {
        hang().jolt('box');
        pass(700);
        expect(shown()).toEqual([false, false]);
        pass(180);
        expect(shown()).toEqual([false, true]);
        pass(120);
        expect(shown()).toEqual([true, true]);
        pass(2700);
        expect(shown()).toEqual([true, true]);
        pass(500);
        expect(shown()).toEqual([false, false]);
        expect(browser.pending).toBe(false);
    });

    it('shows only those it is told', () => {
        delete figures[0]?.dataset.figure;
        hang().jolt('edge', ['throws']);
        pass(1000);
        expect(shown()).toEqual([false, true]);
    });

    it('shows one no longer when the page keeps waking it', () => {
        const hung = hang({ reducedMotion: true });
        hung.jolt('box', ['throws']);
        for (let i = 0; i < 4; i += 1) {
            pass(800);
            hung.jolt('box', []);
        }
        expect(shown()).toEqual([false, false]);
    });

    it('shows a figure for longer when another jolt passes', () => {
        const hung = hang();
        hung.jolt('box', ['throws']);
        pass(2000);
        hung.jolt('box', ['throws']);
        pass(2500);
        expect(shown()).toEqual([false, true]);
        pass(1600);
        expect(shown()).toEqual([false, false]);
    });

    it('runs one jolt for what happens at once at the same place', () => {
        const hung = hang();
        const strokes = (): number => drawn().length;
        hung.jolt('box', ['bombs']);
        pass(280);
        const alone = strokes();
        hung.jolt('box', ['throws']);
        pass(20);
        expect(strokes()).toBe(alone);
        // The figure shows as that jolt passes, not later.
        pass(600);
        expect(shown()).toEqual([false, true]);

        hung.jolt('box');
        pass(280);
        hung.jolt('edge');
        pass(40);
        expect(strokes()).toBeGreaterThan(alone * 1.2);
        pass(300);
        hung.jolt('box');
        pass(200);
        expect(strokes()).toBeGreaterThan(alone * 1.2);
    });

    it('knows how late one is, whenever it comes', () => {
        const hung = hang();
        hung.jolt('edge', []);
        pass(400);
        hung.jolt('box', ['throws']);
        pass(290);
        const alone = drawn().length;
        hung.jolt('box', ['throws']);
        pass(10);
        expect(shown()).toEqual([false, false]);
        pass(90);
        // The one from the edge is still there with it, and no third.
        expect(drawn().length).toBeLessThan(alone * 1.1);
        pass(410);
        expect(shown()).toEqual([false, true]);
    });

    it('takes what comes after 0.3 s for another', () => {
        const hung = hang();
        hung.jolt('box');
        pass(300);
        const alone = drawn().length;
        hung.jolt('box');
        pass(100);
        expect(drawn().length).toBeGreaterThan(alone * 1.1);
    });

    it('shows at once what a jolt has passed already', () => {
        const hung = hang();
        hung.jolt('edge', ['bombs']);
        pass(290);
        hung.jolt('edge', ['throws']);
        pass(20);
        expect(shown()).toEqual([true, true]);
    });

    it('only shows the figures under reduced motion', () => {
        hang({ reducedMotion: true }).jolt('box');
        pass(20);
        expect(shown()).toEqual([true, true]);
        expect(sheet()).toBeNull();
        pass(3040);
        expect(shown()).toEqual([false, false]);
    });

    it('dims behind the text', () => {
        const [quiet, text] = [
            [500, 0, 500, 800],
            [0, 0, 10, 10],
        ];
        hang({ quiet: () => quiet }).jolt('box');
        pass(200);
        expect(drawn().at(-1)?.strong).toBeCloseTo(0.2);
        hang({ quiet: () => text }).jolt('box');
        pass(200);
        expect(drawn().at(-1)?.strong).toBe(1);
    });

    it('is as sharp as the screen, within reason', () => {
        vi.stubGlobal('devicePixelRatio', 1.5);
        hang().jolt('box');
        pass(500);
        expect([sheet()?.width, sheet()?.height]).toEqual([1500, 486]);
        expect(sheet()?.style.width).toBe('1000px');
        const [x, y] = head() as [number, number];
        expect(x).toBeGreaterThan(800);
        expect(y).toBe(18);
        expect(drawn().at(-1)?.wide).toBeCloseTo(1.95);
    });

    it.each([
        [3, 1000, 2],
        [2, 8000, 1.24],
    ])(
        'on a screen of %d, a page of %d px has %d at most',
        (ratio, width, pixels) => {
            vi.stubGlobal('devicePixelRatio', ratio);
            hang({ view: () => lineView({ width }) }).jolt('box');
            pass(20);
            expect((sheet()?.width ?? 0) / width).toBeCloseTo(pixels, 2);
        },
    );

    it('follows the page when it moves it, a jolt on its way too', () => {
        let horizon = 500;
        let foot = Infinity;
        const hung = hang({
            view: () => lineView({ horizon }),
            foot: () => foot,
        });
        hung.jolt('box');
        pass(500);
        [horizon, foot] = [600, 650];
        const frames = pen?.log.length ?? 0;
        hung.place();
        expect(pen?.log.length).toBeGreaterThan(frames);
        expect(sheet()?.style.transform).toBe('translateY(388px)');
        expect(sheet()?.height).toBe(274);
        expect(figures[0]?.style.transform).toMatch(/^translate\(83px, 400px/);
    });

    it('goes with the picture, its figures too, and shows none after', () => {
        const hung = hang();
        hung.jolt('box');
        pass(880);
        expect(shown()).toEqual([false, true]);
        hung.vanish();
        canvas.remove();
        expect(sheet()).toBeNull();
        expect(shown()).toEqual([false, false]);
        pass(1000);
        hung.jolt('box');
        expect(browser.pending).toBe(false);
        pass(2000);
        expect(shown()).toEqual([false, false]);

        // Back, it shows them as long as at first.
        backdrop.prepend(canvas);
        hung.jolt('box');
        pass(3500);
        expect(shown()).toEqual([true, true]);
    });

    it('stops for good', () => {
        const hung = hang();
        hung.jolt('box');
        pass(100);
        hung.stop();
        expect(sheet()).toBeNull();
        expect(browser.pending).toBe(false);
        expect(browser.watching).toBe(false);
    });

    it('shows the figures without a pen', () => {
        pen = null;
        hang().jolt('box');
        pass(1000);
        expect(shown()).toEqual([true, true]);
        expect(sheet()).toBeNull();
    });
});
