import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Layer } from '../../../../../assets/game/hologram/line/layer';
import { FakePen } from '../squirrel/fake_pen';

let pen: FakePen | null;
let picture: HTMLElement;
let page: HTMLElement;
beforeEach(() => {
    vi.stubGlobal('devicePixelRatio', 1);
    pen = new FakePen();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
        () => pen as never,
    );
    page = document.createElement('div');
    picture = document.createElement('canvas');
    page.append(picture, document.createElement('p'));
});
afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});
const canvas = (): HTMLCanvasElement | null =>
    page.querySelector('.power-line');

it('is a band of the page right over the picture, that nobody is told about', () => {
    const layer = new Layer();
    layer.fit(100, 400, 1000);
    expect(canvas()).toBeNull();
    expect(layer.show(picture)).toBe(pen);
    expect(picture.nextElementSibling).toBe(canvas());
    expect(canvas()?.ariaHidden).toBe('true');
    expect([canvas()?.width, canvas()?.height]).toEqual([1000, 300]);
    expect(canvas()?.style.width).toBe('1000px');
    expect(canvas()?.style.height).toBe('300px');
    expect(canvas()?.style.transform).toBe('translateY(100px)');
    expect(layer.at({ x: 20, y: 150 })).toEqual({ x: 20, y: 50 });
});

it('is blank each time, and put there once', () => {
    const put = vi.spyOn(picture, 'after');
    const layer = new Layer();
    layer.fit(100, 400, 1000);
    layer.show(picture);
    layer.show(picture);
    expect(put).toHaveBeenCalledTimes(1);
    expect(pen?.log).toEqual([
        { does: 'clear', box: [0, 0, 1000, 300] },
        { does: 'clear', box: [0, 0, 1000, 300] },
    ]);
    layer.hide();
    expect(canvas()).toBeNull();
});

it.each([
    ['as sharp as the screen', 1.5, 1000, 1.5],
    ['twice as sharp as the page at most', 3, 1000, 2],
    ['less so on a very large page', 2, 5000, Math.sqrt(4e6 / 1.5e6)],
])('is %s', (_, ratio, width, pixels) => {
    vi.stubGlobal('devicePixelRatio', ratio);
    const layer = new Layer();
    layer.fit(100, 400, width);
    layer.show(picture);
    expect(layer.pixels).toBeCloseTo(pixels);
    expect(canvas()?.width).toBe(Math.round(width * pixels));
    expect(canvas()?.height).toBe(Math.round(300 * pixels));
    expect(canvas()?.style.width).toBe(`${String(width)}px`);
    const { x, y } = layer.at({ x: 20, y: 150 });
    expect(x).toBeCloseTo(20 * pixels);
    expect(y).toBeCloseTo(50 * pixels);
});

it('is not there without a pen', () => {
    pen = null;
    const layer = new Layer();
    layer.fit(100, 400, 1000);
    expect(layer.show(picture)).toBeNull();
    expect(canvas()).toBeNull();
});
