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
const pen = { font: '', measureText };

// A text of three lines in a box of 80 px from 100: its middle is at 140. The pen puts
// the baseline 24 px under the top of a line, and draws from 15 px over it to 4 under.
beforeEach(() => {
    canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
    canvas.mockReturnValue(pen as unknown as CanvasRenderingContext2D);
    measureText.mockReturnValue({
        fontBoundingBoxAscent: 24,
        actualBoundingBoxAscent: 15,
        actualBoundingBoxDescent: 4,
    });
});

afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    measureText.mockReset();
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

    it('is unknown where the browser has no canvas', async () => {
        const fresh = await loaded();
        canvas.mockReturnValue(null);

        expect(fresh(text())).toBeUndefined();
    });

    it('is measured with one canvas for all the texts', async () => {
        const fresh = await loaded();
        fresh(text('A'));
        fresh(text('B'));

        expect(canvas).toHaveBeenCalledExactlyOnceWith('2d');
    });
});
