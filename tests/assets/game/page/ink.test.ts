import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
    type MockInstance,
} from 'vitest';
import { inkOf } from '../../../../assets/game/page/ink';
import { rect, select } from '../dom';

const measureText = vi.fn();
let canvas: MockInstance<HTMLCanvasElement['getContext']>;
const fillText = vi.fn();
// What the canvas holds of a text halfway up: a line of its pixels, by how much each shows.
let strip: (width: number) => number[];
const getImageData = (
    _x: number,
    _y: number,
    width: number,
    rows: number,
): { data: number[] } => ({
    data: Array.from({ length: rows }, (_, y) =>
        // Only the last row of the strip is drawn on.
        (y === rows - 1 ? strip(width) : Array<number>(width).fill(0)).flatMap(
            (alpha) => [255, 255, 255, alpha],
        ),
    ).flat(),
});
const sheet = {
    width: 0,
    height: 0,
};
const pen = { font: '', measureText, fillText, getImageData, canvas: sheet };

// A text of three lines in a box of 80 px from 100: its middle is at 140. The pen puts
// the baseline 24 px under the top of a line, and draws from 15 px over it to 4 under.
beforeEach(() => {
    canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
    canvas.mockReturnValue(pen as unknown as CanvasRenderingContext2D);
    measureText.mockReturnValue({
        fontBoundingBoxAscent: 24,
        actualBoundingBoxAscent: 15,
        actualBoundingBoxDescent: 4,
        width: 29.5,
    });
    // From 6 px to 20 into the canvas, a pixel barely touched on each side.
    strip = (width): number[] =>
        Array.from({ length: width }, (_, x) =>
            x >= 6 && x < 20 ? 97 : x === 5 || x === 20 ? 96 : 0,
        );
});

afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    measureText.mockReset();
    fillText.mockReset();
});

const text = (
    inner = ' Dev ',
    style = 'background-color: rgba(0, 0, 0, 0)',
    lines = [rect(0, 110, 90, 20), rect(0, 125, 90, 20), rect(0, 140, 50, 20)],
): HTMLElement => {
    document.body.innerHTML = `<p style="font: italic 700 40px Baloo; ${style}">${inner}</p>`;
    const p = select('p');
    vi.spyOn(p, 'getBoundingClientRect').mockReturnValue(rect(0, 100, 90, 80));
    vi.spyOn(Range.prototype, 'getClientRects').mockImplementation(function (
        this: Range,
    ) {
        const all = this.startContainer === p && this.endOffset > 0;
        return (all ? lines : []) as unknown as DOMRectList;
    });
    return p;
};

// The module as a page finds it: with no canvas yet.
const loaded = async (): Promise<typeof inkOf> => {
    vi.resetModules();
    return (await import('../../../../assets/game/page/ink')).inkOf;
};

describe('where a text is drawn', () => {
    it('goes from the top of what its first line draws to the bottom of its last', () => {
        // 110 + 24 - 15 and 140 + 24 + 4, from 140.
        expect(inkOf(text())).toEqual({ top: -21, bottom: 28 });
    });

    it('is measured with the font of the element, without the spaces around it', () => {
        inkOf(text());

        expect(pen.font).toBe('italic 700 40px Baloo');
        expect(measureText).toHaveBeenCalledExactlyOnceWith('Dev');
    });

    it('is not for what a background shows whole, or has no text', () => {
        expect(
            inkOf(text('A', 'background-color: rgb(0, 0, 1)')),
        ).toBeUndefined();
        // The background may be its face's.
        expect(
            inkOf(text('A<i style="background-color: rgb(0, 0, 1)">b</i>')),
        ).toBeUndefined();
        expect(inkOf(text('  '))).toBeUndefined();
        expect(inkOf(text('A', undefined, []))).toBeUndefined();
    });

    it('goes from side to side as far as it is drawn halfway up, on one line', () => {
        const line = text('n', undefined, [rect(203, 110, 30, 20)]);
        vi.spyOn(line, 'getBoundingClientRect').mockReturnValue(
            rect(200, 100, 90, 80),
        );

        // The canvas has 4 px on each side of it: 2 px from its start to 16, in a box whose middle is at 45.
        expect(inkOf(line)).toEqual({
            top: -21,
            bottom: -2,
            left: 3 - 45 + 2,
            right: 3 - 45 + 16,
        });
        expect([sheet.width, sheet.height]).toEqual([38, 4]);
        // Its middle, 5.5 px over its baseline, is in the middle of the strip.
        expect(fillText).toHaveBeenCalledExactlyOnceWith('n', 4, 7.5);
        expect(pen.font).toBe('italic 700 40px Baloo');
    });

    it('keeps its font as the canvas forgets it with its size', async () => {
        let font = '';
        let drawnWith = '';
        const forgetful = {
            measureText,
            getImageData,
            fillText: (): void => {
                drawnWith = font;
            },
            canvas: {
                set width(_: number) {
                    font = '10px sans-serif';
                },
                get width(): number {
                    return 38;
                },
                height: 0,
            },
            get font(): string {
                return font;
            },
            set font(value: string) {
                font = value;
            },
        };
        const fresh = await loaded();
        canvas.mockReturnValue(forgetful as never);

        fresh(text('n', undefined, [rect(3, 110, 30, 20)]));

        expect(drawnWith).toBe('italic 700 40px Baloo');
    });

    it('has no sides where nothing shows halfway up', () => {
        strip = (width): number[] => Array<number>(width).fill(96);

        expect(inkOf(text(':', undefined, [rect(3, 110, 30, 20)]))).toEqual({
            top: -21,
            bottom: -2,
        });
    });

    it('is unknown where the browser has no canvas', async () => {
        const fresh = await loaded();
        canvas.mockReturnValue(null);

        expect(fresh(text())).toBeUndefined();
    });

    it('is measured with one canvas for all the texts', async () => {
        const fresh = await loaded();
        fresh(text('A'));
        fresh(text('B'));

        expect(canvas).toHaveBeenCalledExactlyOnceWith('2d', {
            willReadFrequently: true,
        });
    });
});
