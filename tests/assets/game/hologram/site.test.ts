import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LineOptions } from '../../../../assets/game/hologram/line/line';
import { Site, type SiteOptions } from '../../../../assets/game/hologram/site';
import { HOUSE } from '../../../../assets/game/projection/house';
import { viewOf } from '../../../../assets/game/projection/view';
import { FakeBrowser } from '../frame/fake_environment';
import { layout, screens, sizes, stubScreens, stubSizes, WIRED } from './stage';

const mocks = vi.hoisted(() => ({ lines: [] as unknown[] }));
vi.mock('../../../../assets/game/hologram/line/line', () => ({
    PowerLine: class {
        constructor(readonly options: LineOptions) {
            mocks.lines.push(this);
        }
    },
}));

const frame = document.createElement('div');
const page = { width: 1440, height: 900 };
let backdrop: HTMLElement;
let ground: HTMLElement;
let text: HTMLElement;
let board: HTMLElement;

const siteOf = (more: Partial<SiteOptions> = {}): Site =>
    new Site({
        backdrop,
        ground,
        texts: [text],
        meters: [...board.querySelectorAll('i')],
        board,
        onShown: vi.fn(),
        scene: WIRED,
        ...more,
    });
const lineOf = (
    more: Partial<SiteOptions> = {},
    reducedMotion = false,
): LineOptions => {
    const canvas = document.createElement('canvas');
    const line = siteOf(more).hangLine(canvas, reducedMotion);
    expect(line).toBe(mocks.lines.at(-1));
    const { options } = line as unknown as { options: LineOptions };
    expect(options.canvas).toBe(canvas);
    return options;
};
const box = (
    element: HTMLElement,
    [left, top, width, height]: readonly [number, number, number, number],
): void => {
    layout(element, {
        offsetLeft: () => left,
        offsetTop: () => top,
        offsetWidth: () => width,
        offsetHeight: () => height,
        offsetParent: () => frame,
    });
};

beforeEach(() => {
    mocks.lines.length = 0;
    stubScreens();
    stubSizes();
    [backdrop, ground, board] = ['div', 'div', 'section'].map((name) =>
        document.createElement(name),
    ) as [HTMLElement, HTMLElement, HTMLElement];
    text = document.createElement('p');
    board.innerHTML =
        '<button data-birds></button><p data-figure="bombs"></p><i></i><i></i>';
    layout(backdrop, {
        offsetWidth: () => page.width,
        offsetHeight: () => page.height,
        offsetParent: () => frame,
    });
    layout(ground, { offsetTop: () => page.height - 92 });
    box(text, [10, 20, 30, 40]);
    const places = [
        [900, 750, 60, 58],
        [970, 740, 50, 68],
    ] as const;
    for (const [i, meter] of board.querySelectorAll('i').entries()) {
        box(meter, places[i] ?? [0, 0, 0, 0]);
    }
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('where the page has the picture', () => {
    it('is read each time, with the house unless it is another scene', () => {
        const site = siteOf({ scene: undefined });
        expect(site.scene).toBe(HOUSE);
        expect(siteOf().scene).toBe(WIRED);
        expect(site.page).toEqual({ ...page, ground: 808, low: undefined });
        expect(site.view).toEqual(viewOf({ ...page, ground: 808 }, HOUSE));
        screens.low = true;
        expect(site.page.low).toBeDefined();
    });

    it('has its boxes by the road and its text', () => {
        const site = siteOf();
        expect(site.boxes).toEqual([
            { x: 900, y: 750, width: 60, height: 58 },
            { x: 970, y: 740, width: 50, height: 68 },
        ]);
        expect(site.quiet.slice(0, 5)).toEqual([10, 20, 30, 40, 0]);
    });

    it('has its garden there too', () => {
        const { garden, view } = siteOf({ scene: undefined });
        expect(garden.scenery.names).toEqual(['armchair']);
        expect(garden.scenery.hiddenAt(5000)).toHaveLength(2);
        expect(
            garden.scenery.scale * (garden.scenery.roofs?.eye.focal ?? 0),
        ).toBeCloseTo(view.focal);
    });

    it('is watched, with what the picture is drawn around', () => {
        const change = vi.fn();
        const stop = siteOf().watch({ onSize: change, onDensity: vi.fn() });
        expect(sizes.watched).toEqual([
            backdrop,
            text,
            ...board.querySelectorAll('i'),
        ]);
        expect(change).not.toHaveBeenCalled();
        sizes.change();
        expect(change).toHaveBeenCalledTimes(1);
        expect(sizes.disconnect).not.toHaveBeenCalled();
        stop();
        expect(sizes.disconnect).toHaveBeenCalledTimes(1);
    });

    it('says each time the window comes to a screen of another density', () => {
        const onDensity = vi.fn();
        const stop = siteOf().watch({ onSize: vi.fn(), onDensity });
        expect(onDensity).not.toHaveBeenCalled();
        screens.move(2);
        expect(onDensity).toHaveBeenCalledTimes(1);
        screens.move(1.5);
        expect(onDensity).toHaveBeenCalledTimes(2);
        expect(screens.asked).toEqual([
            '(resolution: 1dppx)',
            '(resolution: 2dppx)',
            '(resolution: 1.5dppx)',
        ]);
        stop();
        screens.move(1);
        expect(onDensity).toHaveBeenCalledTimes(2);
    });
});

describe('the power line over it', () => {
    it('gets what it needs of the page', () => {
        const random = (): number => 0.3;
        const environment = new FakeBrowser();
        const options = lineOf({ random, environment });
        expect(options).toMatchObject({
            scene: WIRED,
            line: WIRED.line,
            figures: [board.querySelector('p')],
            words: board.querySelector('button'),
            reducedMotion: false,
        });
        expect(options.random).toBe(random);
        expect(options.environment).toBe(environment);
        expect(options.view()).toMatchObject({ width: 1440, height: 900 });
        expect(options.quiet().slice(0, 5)).toEqual([10, 20, 30, 40, 0]);
        expect(options.meters()).toEqual([
            { left: 900, top: 750, right: 960, bottom: 808 },
            { left: 970, top: 740, right: 1020, bottom: 808 },
        ]);
        expect(options.page()).toEqual([
            { left: 10, top: 20, right: 40, bottom: 60, opens: 0 },
        ]);
    });

    it('knows where someone is in the scene', () => {
        expect(lineOf().visitor()).toBeUndefined();
        const visitor = (): { x: number; y: number } => ({ x: 3, y: 4 });
        expect(lineOf({ visitor }).visitor()).toEqual({ x: 3, y: 4 });
    });

    it('knows where the cards are, and how much wider they open', () => {
        const cards = document.createElement('nav');
        cards.dataset.clear = '7';
        layout(cards, { offsetParent: () => null });
        vi.spyOn(cards, 'getBoundingClientRect').mockReturnValue(
            new DOMRect(100, 200, 30, 40),
        );
        expect(lineOf({ texts: [], clear: [cards] }).page()).toEqual([
            { left: 100, top: 200, right: 130, bottom: 240, opens: 7 },
        ]);
    });

    it('goes without the page’s board, with dice of its own', () => {
        const options = lineOf({ board: undefined, meters: [] }, true);
        expect(options.figures).toEqual([]);
        expect(options.words).toBeUndefined();
        expect(options.meters()).toEqual([]);
        expect(options.random).toBe(Math.random);
        expect(options.reducedMotion).toBe(true);
        board.innerHTML = '';
        expect(lineOf().words).toBeUndefined();
    });

    it('is not in a scene without one', () => {
        const { camera, floor, road, colors, objects } = WIRED;
        const scene = { camera, floor, road, colors, objects };
        expect(
            siteOf({ scene }).hangLine(document.createElement('canvas'), false),
        ).toBeUndefined();
    });
});
