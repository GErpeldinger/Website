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
import type { Box, Taken } from '../../../../../assets/game/hologram/line/room';
import { FakeBrowser } from '../../frame/fake_environment';
import { fakePaths, FakePen, type Drawn } from '../squirrel/fake_pen';
import { line, lineScene, lineView } from './line_scene';

let pen: FakePen | null;
let browser: FakeBrowser;
let backdrop: HTMLElement;
let canvas: HTMLCanvasElement;
let figures: HTMLElement[];
let words: HTMLElement;

beforeEach(() => {
    vi.stubGlobal('devicePixelRatio', 1);
    fakePaths();
    pen = new FakePen();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
        () => pen as never,
    );
    browser = new FakeBrowser();
    backdrop = document.createElement('div');
    canvas = document.createElement('canvas');
    backdrop.append(canvas, document.createElement('svg'));
    words = document.createElement('button');
    words.hidden = true;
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
        words,
        view: (): ReturnType<typeof lineView> => lineView(),
        quiet: (): number[] => [],
        meters: (): [] => [],
        visitor: (): undefined => undefined,
        page: (): [] => [],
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
// The picture is whole, and what shows then is gone.
const settled = (options: Partial<LineOptions> = {}): PowerLine => {
    const hung = hang(options);
    hung.arrive();
    browser.pass(8000);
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
            'translate(83px, 300px) translate(-50%)',
            'translate(233px, 300px) translate(-50%)',
        ]);
    });

    it('stands them on it, or hangs them under it where something of the page may open', () => {
        for (const [i, figure] of figures.entries()) {
            Object.defineProperty(figure, 'offsetHeight', { value: 10 + i });
        }
        const card = { left: 400, top: 200, right: 410, bottom: 295 };
        const place = (opens: number): string | undefined => {
            hang({ page: () => [{ ...card, opens }] });
            return figures[0]?.style.transform;
        };
        // As high as the highest of them. The second one ends at 308.
        expect(place(93)).toBe('translate(83px, 304px) translate(-50%)');
        expect(figures.map(({ dataset }) => dataset.under)).toEqual(['', '']);
        expect(place(92)).toBe('translate(83px, 289px) translate(-50%)');
        expect(figures[0]?.dataset.under).toBeUndefined();
    });

    it('draws a jolt right over the picture, for nobody to be told', () => {
        const hung = settled();
        const put = vi.spyOn(canvas, 'after');
        hung.jolt('box');
        pass(60);
        expect(put).toHaveBeenCalledTimes(1);
        const element = sheet();
        expect(canvas.nextElementSibling).toBe(element);
        expect(element?.ariaHidden).toBe('true');
        // From over the wire down to the foot of the pole.
        expect([element?.width, element?.height]).toEqual([1000, 542]);
        expect(element?.style.width).toBe('1000px');
        expect(element?.style.height).toBe('542px');
        expect(element?.style.transform).toBe('translateY(70px)');
        expect(pen?.log.at(0)).toEqual({
            does: 'clear',
            box: [0, 0, 1000, 542],
        });
    });

    it('runs it up the pole, then along the wire, and takes its canvas away after', () => {
        const hung = settled();
        hung.jolt('box');
        pass(100);
        expect(head()).toMatchObject([900, expect.any(Number)]);
        pass(400);
        const [x, y] = head() as [number, number];
        expect(x).toBeGreaterThan(500);
        expect(x).toBeLessThan(700);
        expect(y).toBe(230);
        expect(drawn().map(({ ink }) => ink)).toContain(tint('#ffcc00', 0.9));
        expect(drawn().at(-1)?.ink).toBe(tint('#ffffff', 0.9));

        pass(800);
        expect(sheet()).toBeNull();
        pass(4000);
        expect(browser.pending).toBe(false);
    });

    it('runs one from the edge of the page the other way', () => {
        settled().jolt('edge');
        pass(200);
        const [x] = head() as [number];
        expect(x).toBeGreaterThan(100);
        expect(x).toBeLessThan(300);
    });

    it('shows the figures that stand past the end of the wire, from either side', () => {
        const hung = settled({ view: () => lineView({ center: 1700 }) });
        hung.jolt('edge');
        pass(20);
        expect(shown()).toEqual([true, false]);
        pass(1000);
        expect(shown()).toEqual([true, true]);
    });

    it('is white for a color that the scene does not have', () => {
        const colors = {};
        settled({ scene: { ...lineScene, colors } }).jolt('box');
        pass(200);
        expect(new Set(drawn().map(({ ink }) => ink))).toEqual(
            new Set([tint('#ffffff', 0.9)]),
        );
    });

    it('shows each figure as the jolt passes, for three seconds', () => {
        settled().jolt('box');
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
        settled().jolt('edge', ['throws']);
        pass(1000);
        expect(shown()).toEqual([false, true]);
    });

    it('shows one no longer when the page keeps waking it', () => {
        const hung = settled({ reducedMotion: true });
        hung.jolt('box', ['throws']);
        for (let i = 0; i < 4; i += 1) {
            pass(800);
            hung.jolt('box', []);
        }
        expect(shown()).toEqual([false, false]);
    });

    it('shows a figure for longer when another jolt passes', () => {
        const hung = settled();
        hung.jolt('box', ['throws']);
        pass(2000);
        hung.jolt('box', ['throws']);
        pass(2500);
        expect(shown()).toEqual([false, true]);
        pass(1600);
        expect(shown()).toEqual([false, false]);
    });

    it('runs one jolt for what happens at once at the same place', () => {
        const hung = settled();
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
        const hung = settled();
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

    it('takes what comes after 0.5 s for another', () => {
        const hung = settled();
        hung.jolt('box');
        pass(500);
        const alone = drawn().length;
        hung.jolt('box');
        pass(100);
        expect(drawn().length).toBeGreaterThan(alone * 1.1);
    });

    it('shows at once what a jolt has passed already', () => {
        const hung = settled();
        hung.jolt('edge', ['bombs']);
        pass(290);
        hung.jolt('edge', ['throws']);
        pass(20);
        expect(shown()).toEqual([true, true]);
    });

    it('only shows the figures under reduced motion', () => {
        settled({ reducedMotion: true }).jolt('box');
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
        settled({ quiet: () => quiet }).jolt('box');
        pass(200);
        expect(drawn().at(-1)?.strong).toBeCloseTo(0.2);
        settled({ quiet: () => text }).jolt('box');
        pass(200);
        expect(drawn().at(-1)?.strong).toBe(1);
    });

    it('is as sharp as the screen, within reason', () => {
        vi.stubGlobal('devicePixelRatio', 1.5);
        settled().jolt('box');
        pass(500);
        expect([sheet()?.width, sheet()?.height]).toEqual([1500, 813]);
        expect(sheet()?.style.width).toBe('1000px');
        const [x, y] = head() as [number, number];
        expect(x).toBeGreaterThan(800);
        expect(y).toBe(345);
        expect(drawn().at(-1)?.wide).toBeCloseTo(1.95);
    });

    it('follows the page when it moves it, a jolt on its way too', () => {
        let horizon = 500;
        const box = { left: 900, top: 2000, right: 950, bottom: 2100 };
        const hung = settled({
            view: () => lineView({ horizon }),
            meters: () => [{ ...box, top: 3000 }, box],
        });
        hung.jolt('box');
        pass(500);
        [horizon, box.top] = [600, 650];
        const frames = pen?.log.length ?? 0;
        hung.place();
        expect(pen?.log.length).toBeGreaterThan(frames);
        expect(sheet()?.style.transform).toBe('translateY(170px)');
        expect(sheet()?.height).toBe(492);
        expect(figures[0]?.style.transform).toMatch(/^translate\(83px, 400px/);
    });

    it('goes with the picture, its figures too, and shows none after', () => {
        const hung = settled();
        hung.jolt('box');
        pass(880);
        expect(shown()).toEqual([false, true]);
        hung.vanish();
        expect(sheet()).toBeNull();
        expect(shown()).toEqual([false, false]);
        pass(1000);
        hung.jolt('box');
        expect(browser.pending).toBe(false);
        pass(2000);
        expect(shown()).toEqual([false, false]);

        // Back, it shows them for longer than a jolt does: he may be saying what covers them.
        hung.arrive();
        pass(6400);
        expect(shown()).toEqual([true, true]);
        pass(1100);
        expect(shown()).toEqual([false, false]);
    });

    it('shows no figure whose jolt left before the picture went', () => {
        const hung = settled();
        hung.jolt('box');
        pass(300);
        hung.vanish();
        pass(3000);
        expect(shown()).toEqual([false, false]);
    });

    it('stops for good', () => {
        const hung = settled();
        hung.jolt('box');
        pass(100);
        hung.stop();
        expect(sheet()).toBeNull();
        expect(browser.pending).toBe(false);
        expect(browser.watching).toBe(false);
    });

    it('shows the figures without a pen', () => {
        pen = null;
        settled().jolt('box');
        pass(1000);
        expect(shown()).toEqual([true, true]);
        expect(sheet()).toBeNull();
    });
});

describe('the birds of the line', () => {
    const box = (): (string | boolean)[] => [
        words.style.transform,
        words.style.width,
        words.style.height,
    ];
    // Each has one throat: these dice give the same one to those who sit, the flock has the ordinary one.
    const THROATS = [0.35, 0.55].map((heat) => tint('#cc3311', heat));
    const birdsDrawn = (): number =>
        sheet()
            ? drawn().filter(
                  ({ does, ink = '' }) =>
                      does === 'fill' && THROATS.includes(ink),
              ).length
            : 0;
    const fills = (): number =>
        drawn().filter(({ does }) => does === 'fill').length;

    // The middle of the throat of the first of them.
    const middleOf = (): [number, number] => {
        const { path = [] } =
            drawn().find(({ ink = '' }) => THROATS.includes(ink)) ?? {};
        const [xs, ys] = [-2, -1].map((i) =>
            path.map((call) => Number(call.at(i))),
        ) as [number[], number[]];
        const middle = (all: number[]): number =>
            (Math.min(...all) + Math.max(...all)) / 2;
        return [middle(xs), middle(ys)];
    };

    it('come once the picture is whole, however soon they are known', () => {
        const hung = hang();
        hung.gather(1);
        pass(3000);
        expect(sheet()).toBeNull();
        expect(words.hidden).toBe(true);
        hung.arrive();
        expect(words.hidden).toBe(false);
        pass(1000);
        expect(birdsDrawn()).toBe(1);
        pass(5000);
        // It sits there, and nothing is drawn any more.
        expect(sheet()).not.toBeNull();
        expect(browser.pending).toBe(false);
        expect(birdsDrawn()).toBe(1);
        // Its feet on the wire, at 800, 230 px down the canvas.
        const [x, y] = middleOf();
        expect(Math.abs(x - 800)).toBeLessThan(12);
        expect(y).toBeLessThan(230);
        expect(y).toBeGreaterThan(230 - 40);
    });

    it('have what says how many they are over them', () => {
        const hung = settled();
        hung.gather(1);
        // At 800 and 300, a metre being 100 px.
        expect(box()).toEqual(['translate(780px, 255px)', '40px', '67.5px']);
        hung.gather(2);
        expect(box()).toEqual(['translate(680px, 255px)', '140px', '67.5px']);
        // For its words to stay inside the page.
        expect(words.style.getPropertyValue('--from')).toBe('680px');
        expect(words.style.getPropertyValue('--wide')).toBe('140px');
        const last = box();
        hung.gather(0);
        expect(words.hidden).toBe(true);
        expect(box()).toEqual(last);
    });

    it('say it where there is room, over the figures, or under them', () => {
        const said = document.createElement('span');
        words.append(said);
        // On a page that is scrolled by 1000.
        vi.spyOn(words, 'getBoundingClientRect').mockReturnValue(
            new DOMRect(680, -745, 140, 67),
        );
        vi.spyOn(said, 'getBoundingClientRect').mockReturnValue(
            new DOMRect(600, -1, 300, 27),
        );
        const at = (): string => words.style.getPropertyValue('--at');
        const card = { left: 910, top: 0, right: 990, bottom: 240 };
        let opens = 0;
        const hung = settled({ page: () => [{ ...card, opens }] });
        hung.gather(2);
        expect(at()).toBe('-31px');
        opens = 11;
        hung.place();
        // Under their tails.
        expect(at()).toBe('72px');
        // Under the figures too, which the same card sends under the wire.
        for (const figure of figures) {
            Object.defineProperty(figure, 'offsetHeight', { value: 40 });
        }
        card.left = 300;
        card.bottom = 285;
        vi.spyOn(said, 'getBoundingClientRect').mockReturnValue(
            new DOMRect(300, -1, 300, 27),
        );
        hung.place();
        expect(at()).toBe('93px');
    });

    it('leave their seats for others where the page has something', () => {
        const card = { left: 600, top: 0, right: 700, bottom: 300, opens: 90 };
        const hung = settled({ page: () => [card] });
        hung.gather(2);
        // A quarter of a metre aside, whatever it may open to.
        expect(box()[0]).toBe('translate(705px, 255px)');
    });

    it('can be pointed at however small they are, wherever the page moves them', () => {
        let focal = 1000;
        const hung = settled({ view: () => lineView({ focal }) });
        hung.gather(1);
        focal = 100;
        hung.place();
        // 10 px a metre: 4 by 6.75 px, around the same point.
        expect(box()).toEqual(['translate(518px, 466.875px)', '24px', '24px']);
    });

    it('need nothing to say how many they are', () => {
        const hung = settled({ words: undefined });
        hung.gather(1);
        pass(3000);
        expect(birdsDrawn()).toBe(1);
    });

    it('fly off when they leave, and the canvas with them', () => {
        const hung = settled();
        hung.gather(1);
        pass(3000);
        hung.gather(0);
        expect(browser.pending).toBe(true);
        pass(3000);
        expect(sheet()).toBeNull();
        expect(browser.pending).toBe(false);
    });

    it('wake nothing when they are as many as before', () => {
        const hung = settled();
        hung.gather(2);
        pass(3000);
        expect(browser.pending).toBe(false);
        hung.gather(2);
        expect(browser.pending).toBe(false);
    });

    it('stay a while when nobody knows how many there are', () => {
        const hung = settled();
        hung.gather(2);
        pass(3000);
        hung.gather(null);
        pass(4900);
        expect(birdsDrawn()).toBe(2);
        hung.gather(2);
        pass(10_000);
        expect(birdsDrawn()).toBe(2);
        hung.gather(null);
        pass(5100);
        expect(words.hidden).toBe(true);
        pass(3000);
        expect(sheet()).toBeNull();
    });

    it('leave in the end, though the stream says again and again that it is lost', () => {
        const hung = settled();
        hung.gather(2);
        pass(3000);
        hung.gather(null);
        pass(3000);
        hung.gather(null);
        pass(1900);
        expect(words.hidden).toBe(false);
        pass(200);
        expect(words.hidden).toBe(true);
        // Known again, then lost again: as the first time.
        hung.gather(2);
        expect(words.hidden).toBe(false);
        hung.gather(null);
        pass(4900);
        expect(words.hidden).toBe(false);
        pass(200);
        expect(words.hidden).toBe(true);
    });

    it('stay when the stream comes back, however often it was said to be lost', () => {
        const hung = settled();
        hung.gather(2);
        pass(3000);
        hung.gather(null);
        hung.gather(null);
        hung.gather(2);
        pass(6000);
        expect(words.hidden).toBe(false);
    });

    it('are there at once under reduced motion, without a flock', () => {
        const hung = settled({ reducedMotion: true });
        hung.gather(60);
        pass(20);
        expect(browser.pending).toBe(false);
        expect(birdsDrawn()).toBe(2);
        expect(words.hidden).toBe(false);
    });

    it('have a flock over them when they are many, that rests in between', () => {
        const hung = settled();
        hung.gather(11);
        pass(3000);
        expect(birdsDrawn()).toBe(2 + 5);
        const ys = drawn()
            .slice(0, 5 * 4)
            .flatMap(({ path = [] }) =>
                path.map((call) => Number(call.at(-1))),
            );
        // 105 px over the wire, give or take.
        expect(Math.min(...ys)).toBeGreaterThan(230 - 105 - 90);
        expect(Math.max(...ys)).toBeLessThan(230 - 20);
        pass(10_000);
        expect(birdsDrawn()).toBe(2);
        expect(browser.pending).toBe(false);
        pass(25_000);
        expect(birdsDrawn()).toBe(2 + 5);
    });

    it('feel a jolt as it passes under them, and sit again', () => {
        const hung = settled();
        hung.gather(2);
        pass(3000);
        expect(browser.pending).toBe(false);
        const before = fills();
        hung.jolt('box');
        // The first is 400 px along the way of 1240, the second 500.
        pass(300);
        expect(fills()).toBe(before);
        pass(60);
        // It opens its two wings.
        expect(fills()).toBe(before + 2);
        pass(3000);
        expect(fills()).toBe(before);
        expect(browser.pending).toBe(false);
    });

    it('feel one jolt for what happens at once at the same place', () => {
        const hung = settled();
        hung.gather(1);
        pass(3000);
        const before = fills();
        hung.jolt('edge');
        pass(200);
        hung.jolt('edge');
        // The first jolt passed at 677 ms, and what it did is over.
        pass(790);
        expect(fills()).toBe(before);
    });

    it('move a little by themselves, now and then', () => {
        const hung = settled();
        hung.gather(1);
        pass(7990);
        expect(browser.pending).toBe(false);
        pass(20);
        expect(browser.pending).toBe(true);
        pass(3000);
        expect(browser.pending).toBe(false);
    });

    describe('in a storm', () => {
        // Four jolts from different ends, or far enough from each other to be four.
        const storm = (hung: PowerLine): void => {
            for (const from of ['box', 'edge', 'box', 'edge'] as const) {
                hung.jolt(from);
                pass(260);
            }
        };
        const lone = (options: Partial<LineOptions> = {}): PowerLine => {
            const hung = settled(options);
            hung.gather(1);
            pass(3000);
            storm(hung);
            pass(1700);
            return hung;
        };

        // On the roof, at 600 and 450: its throat is a little over 380 px down the canvas.
        const isOnRoof = (): boolean => {
            const [x, y] = middleOf();
            return Math.abs(x - 600) < 12 && y < 380 && y > 380 - 40;
        };

        it('leave the wire, with what says how many they are over it still', () => {
            lone();
            expect(birdsDrawn()).toBe(1);
            expect(isOnRoof()).toBe(true);
            expect(words.hidden).toBe(false);
            expect(box()).toEqual([
                'translate(780px, 255px)',
                '40px',
                '67.5px',
            ]);
        });

        it('are no larger on what is nearer than the wire', () => {
            // At the same point of the page, where a metre is twice as long.
            const perches = [{ name: 'box', at: [0.5, 0.25, -5] as const }];
            lone({ line: { ...line, perches } });
            expect(isOnRoof()).toBe(true);
        });

        it('go to no perch behind what the page has, its boxes or its figures', () => {
            const card = { left: 590, top: 430, right: 610, bottom: 440 };
            for (const options of [
                { page: (): Taken[] => [{ ...card, opens: 0 }] },
                { meters: (): Box[] => [card] },
            ]) {
                const hung = lone(options);
                pass(2000);
                expect(birdsDrawn()).toBe(0);
                hung.stop();
            }
            // Just over the wire, where the second figure stands: at 233 and 290.
            const perches = [{ name: 'sign', at: [-2.67, 2.1, 0] as const }];
            const withSign = { line: { ...line, perches } };
            const onSign = lone(withSign);
            expect(birdsDrawn()).toBe(1);
            onSign.stop();
            for (const figure of figures) {
                Object.defineProperty(figure, 'offsetHeight', { value: 40 });
            }
            lone(withSign);
            pass(2000);
            expect(birdsDrawn()).toBe(0);
        });

        it('fly off as the picture shakes', () => {
            const hung = lone();
            expect(birdsDrawn()).toBe(1);
            hung.scare();
            expect(browser.pending).toBe(true);
            pass(3100);
            expect(birdsDrawn()).toBe(0);
        });

        it('keep a metre and a half away from who is in the scene', () => {
            let at = { x: 600, y: 600 };
            lone({ visitor: () => at });
            expect(isOnRoof()).toBe(true);
            at = { x: 510, y: 330 };
            pass(500);
            expect(isOnRoof()).toBe(true);
            at = { x: 511, y: 331 };
            pass(3400);
            expect(birdsDrawn()).toBe(0);
        });
    });

    it('are drawn as sharp as the screen, and dim behind the text', () => {
        const middle = (options?: Partial<LineOptions>): [number, number] => {
            const hung = settled(options);
            hung.gather(1);
            pass(3000);
            const at = middleOf();
            hung.stop();
            return at;
        };
        const [x, y] = middle();
        vi.stubGlobal('devicePixelRatio', 2);
        const sharp = middle({ quiet: () => [700, 0, 300, 800] });
        expect(drawn()[0]?.strong).toBeCloseTo(0.2);
        expect(sharp[0]).toBeCloseTo(2 * x);
        expect(sharp[1]).toBeCloseTo(2 * y);
    });

    it('go with the picture, and come again with it', () => {
        const hung = settled();
        hung.gather(11);
        pass(3000);
        hung.vanish();
        expect(words.hidden).toBe(true);
        expect(sheet()).toBeNull();
        pass(60_000);
        expect(sheet()).toBeNull();
        hung.arrive();
        pass(3000);
        expect(birdsDrawn()).toBe(2 + 5);
    });
});
