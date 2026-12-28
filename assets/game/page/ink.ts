import type { PieceSpec } from '../physics/world';

const CLEAR = 'rgba(0, 0, 0, 0)';

// One for the whole page: a canvas for each letter would be made again at every measure.
let pen: CanvasRenderingContext2D | null | undefined;

// Where the text of an element is drawn, from the element's middle: its line box is taller, and an `o`
// lower than an `l`. Undefined when a background shows its whole box, or when it has no text.
export const inkOf = (element: HTMLElement): PieceSpec['ink'] => {
    const { backgroundColor, fontFamily, fontSize, fontStyle, fontWeight } =
        getComputedStyle(element);
    if (backgroundColor !== CLEAR) {
        return undefined;
    }
    const text = element.textContent.trim();
    pen ??= document.createElement('canvas').getContext('2d');
    const range = document.createRange();
    range.selectNodeContents(element);
    const lines = [...range.getClientRects()];
    const first = lines[0];
    const last = lines.at(-1);
    if (!text || !pen || !first || !last) {
        return undefined;
    }
    pen.font = `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`;
    const {
        actualBoundingBoxAscent,
        actualBoundingBoxDescent,
        fontBoundingBoxAscent,
    } = pen.measureText(text);
    const box = element.getBoundingClientRect();
    const middle = box.top + box.height / 2;
    const baseline = fontBoundingBoxAscent - middle;
    return {
        top: first.top + baseline - actualBoundingBoxAscent,
        bottom: last.top + baseline + actualBoundingBoxDescent,
    };
};
