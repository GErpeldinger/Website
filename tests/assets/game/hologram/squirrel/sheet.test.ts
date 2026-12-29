import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
    type Mock,
} from 'vitest';
import { Sheet } from '../../../../../assets/game/hologram/squirrel/sheet';
import { FakePen } from './fake_pen';

let pen: FakePen | null;
let getContext: Mock;
beforeEach(() => {
    pen = new FakePen();
    vi.stubGlobal('devicePixelRatio', 1);
    getContext = vi
        .spyOn(HTMLCanvasElement.prototype, 'getContext')
        .mockImplementation(() => pen as never);
});
afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

const boxes = (): (number[] | undefined)[] | undefined =>
    pen?.log.map(({ box }) => box);

describe('the sheet', () => {
    it('is a canvas of the page that nobody is told about', () => {
        const { element } = new Sheet();
        expect(element.className).toBe('squirrel');
        expect(element.ariaHidden).toBe('true');
        expect(getContext).toHaveBeenCalledWith('2d');
    });

    it('goes around who stands there, on whole pixels, blank', () => {
        const sheet = new Sheet();
        const placed = sheet.place({ x: 200.4, y: 300.3, unit: 20 });
        const { element } = sheet;
        // 68 px and 64 px, to the next step of 32.
        expect([element.width, element.height]).toEqual([96, 64]);
        expect(element.style.width).toBe('96px');
        expect(element.style.height).toBe('64px');
        expect(element.style.transform).toBe('translate(152px, 268px)');
        expect(boxes()).toEqual([[0, 0, 96, 64]]);
        expect(placed?.pen).toBe(pen);
        expect(placed?.at[0]).toBeCloseTo(48.4);
        expect(placed?.at[1]).toBeCloseTo(32.3);
        expect(placed).toMatchObject({ unit: 20, pixels: 1 });
    });

    it.each([
        [1.5, 1.5],
        [2, 2],
        [3, 2],
    ])('is as sharp as a screen of %d, twice at most', (ratio, pixels) => {
        vi.stubGlobal('devicePixelRatio', ratio);
        const sheet = new Sheet();
        const placed = sheet.place({ x: 200.5, y: 300, unit: 20 });
        expect(sheet.element.width).toBe(96 * pixels);
        expect(sheet.element.style.width).toBe('96px');
        expect(placed).toMatchObject({ unit: 20 * pixels, pixels });
        expect(placed?.at).toEqual([48.5 * pixels, 32 * pixels]);
    });

    it('is only given a size when it changes', () => {
        const sheet = new Sheet();
        const width = vi.spyOn(sheet.element, 'width', 'set');
        const height = vi.spyOn(sheet.element, 'height', 'set');
        sheet.place({ x: 0, y: 0, unit: 20 });
        sheet.place({ x: 50, y: 0, unit: 19.5 });
        expect(width).toHaveBeenCalledTimes(1);
        // Only wider, then only higher.
        sheet.place({ x: 0, y: 0, unit: 29 });
        expect(width).toHaveBeenCalledTimes(2);
        sheet.place({ x: 0, y: 0, unit: 37 });
        expect(height).toHaveBeenCalledTimes(3);
        expect(sheet.element.width).toBe(128);
        sheet.place({ x: 0, y: 0, unit: 40 });
        expect(sheet.element.width).toBe(160);
        expect(height).toHaveBeenCalledTimes(4);
    });

    it('takes away what is behind something', () => {
        vi.stubGlobal('devicePixelRatio', 2);
        const sheet = new Sheet();
        sheet.place({ x: 200, y: 300, unit: 20 });
        sheet.hide({ x: 210, y: 290, width: 30, height: 5 });
        expect(boxes()?.[1]).toEqual([
            2 * (210 - 152),
            2 * (290 - 268),
            60,
            10,
        ]);
    });

    it('draws nothing where the browser gives no pen', () => {
        pen = null;
        const sheet = new Sheet();
        expect(sheet.place({ x: 0, y: 0, unit: 20 })).toBeUndefined();
        expect(() => {
            sheet.hide({ x: 0, y: 0, width: 1, height: 1 });
        }).not.toThrow();
    });
});
