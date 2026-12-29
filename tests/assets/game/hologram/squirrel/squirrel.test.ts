import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    Squirrel,
    type SquirrelOptions,
} from '../../../../../assets/game/hologram/squirrel/squirrel';
import { tint } from '../../../../../assets/game/hologram/squirrel/pencil';
import type {
    Habitat,
    Scene,
} from '../../../../../assets/game/projection/scene';
import { viewOf } from '../../../../../assets/game/projection/view';
import { FakeBrowser } from '../../frame/fake_environment';
import { fakePaths, FakePen } from './fake_pen';

const habitat: Habitat = {
    coat: 'russet',
    belly: 'down',
    tall: 1,
    covers: [],
    runs: [
        {
            name: 'one',
            path: [
                { at: [0, 0, 0] },
                { at: [2.4, 0, 0], stay: 'look' },
                { at: [9.6, 0, 0] },
            ],
        },
        { name: 'two', path: [{ at: [2.4, 0, 0] }, { at: [0, 0, 0] }] },
    ],
};
const scene: Scene = {
    camera: { eye: [0, 1, -10], yaw: 0, focus: 10 },
    floor: 0,
    road: 5,
    colors: {
        russet: { light: '#ff8000', strength: 1 },
        down: { light: '#ffeedd', strength: 1 },
    },
    objects: [],
};
const view = {
    ...viewOf({ width: 1440, height: 900, ground: 808 }, scene),
    center: 100,
    horizon: 300,
    focal: 300,
    quiet: 0.2,
};

let browser: FakeBrowser;
let pen: FakePen;
let backdrop: HTMLElement;
let canvas: HTMLCanvasElement;
let squirrel: Squirrel;
const onSeen = vi.fn();
const quiet = vi.fn(() => [0, 0, 0, 0]);
const tear = vi.fn<SquirrelOptions['tear']>(() => 0);
const occupied = vi.fn<SquirrelOptions['occupied']>(() => false);

const live = (over: Partial<SquirrelOptions> = {}): Squirrel => {
    squirrel = new Squirrel({
        scene,
        habitat,
        canvas,
        view: (): typeof view => view,
        quiet,
        tear,
        occupied,
        random: (): number => 0,
        environment: browser,
        onSeen,
        ...over,
    });
    return squirrel;
};
const sheet = (): HTMLElement | null => backdrop.querySelector('.squirrel');
// Its feet are that far from the left of its sheet, 96 wide.
const x = (): number =>
    Number(
        /translate\((-?[\d.]+)px/.exec(sheet()?.style.transform ?? '')?.[1],
    ) + 64;
// When each real timeout goes off.
const dues = new WeakMap<object, number>();
// One frame, or the real timeout it sleeps through.
const pass = (ms: number): void => {
    const end = browser.time + ms;
    while (browser.time < end) {
        if (browser.pending) {
            browser.frame(Math.min(end, browser.time + 10));
            continue;
        }
        const [timeout] = browser.timeouts.values();
        if (!timeout) {
            browser.time = end;
            return;
        }
        const due = dues.get(timeout) ?? browser.time + timeout.delay;
        dues.set(timeout, due);
        browser.time = Math.min(end, due);
        if (due > end) {
            return;
        }
        browser.fireTimeout();
    }
};
const drawings = (): number =>
    pen.log.filter(({ does }) => does === 'save').length;

beforeEach(() => {
    vi.clearAllMocks();
    fakePaths();
    vi.stubGlobal('devicePixelRatio', 1);
    pen = new FakePen();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
        () => pen as never,
    );
    browser = new FakeBrowser();
    backdrop = document.createElement('div');
    canvas = document.createElement('canvas');
    backdrop.append(canvas, document.createElement('svg'));
});
afterEach(() => {
    squirrel.stop();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('when it comes', () => {
    it('comes half a minute after the page, then once a minute at most', () => {
        live();
        browser.frame(0);
        expect(browser.pending).toBe(false);
        pass(29_900);
        expect(sheet()).toBeNull();
        pass(200);
        expect(sheet()?.previousElementSibling).toBe(canvas);
        pass(30_000);
        expect(sheet()).toBeNull();
        pass(28_000);
        expect(sheet()).toBeNull();
        pass(3000);
        expect(sheet()).not.toBeNull();
    });

    it('waits as long as the dice say', () => {
        live({ random: () => 0.5 });
        pass(44_000);
        expect(sheet()).toBeNull();
        pass(1500);
        expect(sheet()).not.toBeNull();
    });

    it('comes when it is called, on that run, or on one at random', () => {
        live({ random: () => 0.6 });
        squirrel.come('one');
        pass(20);
        expect(x()).toBeLessThan(110);
        const { log } = pen;
        expect(log.some(({ ink }) => ink === tint('#ff8000', 0.74))).toBe(true);
        expect(log.some(({ ink }) => ink === tint('#ffeedd', 0.6, 0.8))).toBe(
            true,
        );
        squirrel.come('two');
        pass(20);
        expect(x()).toBeLessThan(110);

        squirrel.vanish();
        squirrel.come();
        pass(20);
        expect(x()).toBeGreaterThan(160);
        squirrel.vanish();
        squirrel.come('none');
        pass(20);
        expect(x()).toBeGreaterThan(160);
    });

    it('takes the first run if the dice go over the last', () => {
        live({ random: () => 1 });
        squirrel.come();
        pass(20);
        expect(x()).toBeLessThan(110);
    });

    it('does not come at night, while someone is there, or with no picture', () => {
        live();
        squirrel.asleep = true;
        squirrel.come();
        expect(sheet()).toBeNull();
        squirrel.asleep = false;
        squirrel.shy = true;
        squirrel.come();
        expect(sheet()).toBeNull();
        squirrel.shy = false;
        // On his way back from there, once what took him has ended.
        occupied.mockReturnValueOnce(true);
        squirrel.come();
        expect(sheet()).toBeNull();
        canvas.remove();
        squirrel.come();
        backdrop.prepend(canvas);
        pass(20);
        expect(drawings()).toBe(0);
        squirrel.come();
        expect(sheet()).not.toBeNull();
    });
});

describe('how it is drawn', () => {
    it('is drawn again after 31 ms, not before', () => {
        live();
        squirrel.come('one');
        browser.frame(0);
        browser.frame(30);
        expect(drawings()).toBe(1);
        browser.frame(31);
        expect(drawings()).toBe(2);
    });

    it('goes on after a long frame that lands just before its next move', () => {
        const path: Habitat['runs'][0]['path'] = [
            { at: [0, 0, 0] },
            // There at 250 ms, until 510.
            { at: [0.6, 0, 0], stay: 'pause' },
            { at: [6, 0, 0] },
        ];
        live({ habitat: { ...habitat, runs: [{ name: 'halt', path }] } });
        squirrel.come('halt');
        browser.frame(0);
        browser.frame(240);
        browser.frame(540);
        expect(browser.pending).toBe(false);
        pass(500);
        expect(browser.pending).toBe(true);
        expect(x()).toBeGreaterThan(125);
    });

    it('is white where the scene lacks its colors', () => {
        live({ habitat: { ...habitat, coat: 'none', belly: 'none' } });
        squirrel.come('one');
        browser.frame(0);
        const inks = pen.log.map(({ ink }) => ink);
        expect(inks).toContain(tint('#ffffff', 0.74));
        expect(inks).toContain(tint('#ffffff', 0.6, 0.8));
    });

    it('climbs what stands on its right', () => {
        const path: Habitat['runs'][0]['path'] = [
            { at: [0, 0, 0] },
            { at: [0, 3, 0], climbs: true },
        ];
        live({ habitat: { ...habitat, runs: [{ name: 'up', path }] } });
        squirrel.come('up');
        browser.frame(0);
        const eye = pen.log.findLast(({ ink }) => ink === '#fff');
        expect(eye?.path?.[0]?.[1]).toBeLessThan(64);
    });

    it('is drawn thirty times a second, and not at all while it holds still', () => {
        live();
        squirrel.come('one');
        pass(1000);
        expect(drawings()).toBeGreaterThan(23);
        expect(drawings()).toBeLessThan(33);
        // It sits up in 170 ms, then looks for 700 at least.
        pass(260);
        const sat = drawings();
        expect(browser.pending).toBe(false);
        pass(500);
        expect(drawings()).toBe(sat);
        pass(1000);
        expect(drawings()).toBeGreaterThan(sat);
    });

    it('is as high as the scene says, but never too small to see', () => {
        live();
        squirrel.come('one');
        pass(20);
        // 30 px high: 102 wide.
        expect(sheet()).toMatchObject({ width: 128 });
        squirrel.stop();
        live({ habitat: { ...habitat, tall: 0.1 } });
        squirrel.come('one');
        pass(20);
        expect(sheet()).toMatchObject({ width: 64 });
    });

    it('faces where it goes', () => {
        live();
        const eye = (): number =>
            (pen.log.findLast(({ ink }) => ink === '#fff')
                ?.path?.[0]?.[1] as number) - 64;
        squirrel.come('one');
        pass(20);
        expect(eye()).toBeGreaterThan(5);
        squirrel.vanish();
        squirrel.come('two');
        pass(20);
        expect(eye()).toBeLessThan(-5);
    });

    it('dims behind the text, and in the leaves', () => {
        live();
        squirrel.come('one');
        pass(20);
        expect(sheet()?.style.opacity).toBe('1');
        squirrel.vanish();
        quiet.mockReturnValueOnce([0, 0, 1000, 1000]);
        squirrel.come('one');
        pass(20);
        expect(Number(sheet()?.style.opacity)).toBeCloseTo(0.2);
    });

    it('fades as the picture is torn, and stays where it is', () => {
        live();
        squirrel.come('one');
        browser.frame(0);
        const before = x();
        squirrel.vanish();
        tear.mockReturnValueOnce(0.5);
        squirrel.come('one');
        browser.frame(1);
        expect(Number(sheet()?.style.opacity)).toBeCloseTo(0.7);
        expect(x()).toBe(before);
        browser.frame(40);
        expect(sheet()?.style.opacity).toBe('1');
    });

    it('is hidden by what it goes behind, which slides in a narrow page', () => {
        const box = [0, 0, -1, 1, 1, -0.5] as const;
        const covers = [
            { box, narrow: 0.5 },
            { box: [0, 0, 0, 1, 1, 0] as const },
        ];
        const hidden = (narrow: boolean): number[][] => {
            pen.log = [];
            live({
                habitat: { ...habitat, covers },
                view: () => ({ ...view, narrow }),
            });
            squirrel.come('one');
            browser.frame(browser.time);
            squirrel.stop();
            return pen.log
                .filter(({ does }) => does === 'clear')
                .slice(1)
                .map(({ box: rect = [] }) => rect);
        };
        const wide = hidden(false);
        // The second is no nearer than it is.
        expect(wide).toHaveLength(1);
        const [left = 0, top = 0, width = 0, height = 0] = wide[0] ?? [];
        expect(left).toBeCloseTo(64);
        expect(top).toBeCloseTo(18);
        expect(width).toBeCloseTo(300 / 9);
        expect(height).toBeCloseTo(300 / 9);
        const slid = hidden(true)[0]?.[0] ?? 0;
        expect(slid).toBeCloseTo(64 + 150 / 9.5);
    });

    it('goes without a pen', () => {
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
            null,
        );
        live();
        squirrel.come('one');
        expect(() => {
            pass(100);
        }).not.toThrow();
    });
});

describe('what it does of the others', () => {
    it('says once where it sits up', () => {
        live();
        squirrel.come('one');
        pass(900);
        expect(onSeen).not.toHaveBeenCalled();
        pass(300);
        pass(2000);
        expect(onSeen).toHaveBeenCalledExactlyOnceWith({ x: 172, y: 330 });
    });

    it('says it as soon as it does', () => {
        live();
        squirrel.come('one');
        for (const time of [0, 250, 500, 750]) {
            browser.frame(time);
        }
        expect(onSeen).not.toHaveBeenCalled();
        browser.frame(1000);
        expect(onSeen).toHaveBeenCalledTimes(1);
    });

    it('bolts from where it is, whenever it came', () => {
        live();
        squirrel.come('two');
        pass(1100);
        expect(sheet()).toBeNull();
        squirrel.come('one');
        pass(500);
        squirrel.scare();
        pass(100);
        expect(x()).toBeGreaterThan(125);
        expect(x()).toBeLessThan(145);
        pass(350);
        expect(sheet()).toBeNull();
    });

    it('bolts when it is scared, once, and is gone', () => {
        live();
        squirrel.scare();
        squirrel.come('one');
        // Asleep where it looks around.
        pass(1300);
        expect(browser.pending).toBe(false);
        squirrel.scare();
        expect(browser.pending).toBe(true);
        pass(300);
        const at = x();
        expect(at).toBeLessThan(172);
        squirrel.scare();
        // It neither starts again nor turns back.
        pass(200);
        expect(x()).toBeLessThan(at - 20);
        pass(150);
        expect(sheet()).toBeNull();
        expect(browser.pending).toBe(false);
        expect(onSeen).toHaveBeenCalledTimes(1);
    });

    it('is not scared in the leaves, where it is hidden already', () => {
        const run = {
            name: 'up',
            path: [
                { at: [0, 0, 0] },
                { at: [0, 3.4, 0], climbs: true, lost: true },
            ],
        } as const;
        live({
            habitat: { ...habitat, runs: [{ ...run, path: [...run.path] }] },
        });
        squirrel.come('up');
        pass(1000);
        expect(Number(sheet()?.style.opacity)).toBeCloseTo(0.5, 1);
        squirrel.scare();
        pass(500);
        expect(Number(sheet()?.style.opacity)).toBeCloseTo(0.25, 1);
    });

    it('leaves when someone comes', () => {
        live();
        squirrel.come('one');
        pass(1300);
        squirrel.shy = false;
        expect(browser.pending).toBe(false);
        squirrel.shy = true;
        pass(700);
        expect(sheet()).toBeNull();
    });

    it('goes home at its pace when night comes', () => {
        live();
        squirrel.come('one');
        pass(500);
        squirrel.asleep = true;
        pass(500);
        expect(sheet()).not.toBeNull();
    });

    it('vanishes at once with the picture, and comes back another time', () => {
        live();
        squirrel.come('one');
        pass(1300);
        squirrel.vanish();
        expect(sheet()).toBeNull();
        // Its rest is forgotten with it.
        squirrel.come('one');
        pass(20);
        expect(browser.pending).toBe(true);
        expect(sheet()).not.toBeNull();
        expect(x()).toBeLessThan(110);
    });

    it('stops for good', () => {
        live();
        squirrel.come('one');
        squirrel.stop();
        expect(sheet()).toBeNull();
        expect(browser.pending).toBe(false);
        expect(browser.watching).toBe(false);
    });

    it('runs nothing on a hidden page', () => {
        live();
        squirrel.come('one');
        pass(300);
        const at = x();
        browser.changeVisibility(true);
        expect(browser.pending).toBe(false);
        browser.time += 60_000;
        browser.changeVisibility(false);
        pass(40);
        expect(Math.abs(x() - at)).toBeLessThan(12);
    });
});
