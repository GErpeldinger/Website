import type { PieceSpec } from '../physics/world';

const CLEAR = 'rgba(0, 0, 0, 0)';

// One for the whole page: a canvas for each letter would be made again at every measure.
let pen: CanvasRenderingContext2D | null | undefined;

// The strip of it that is looked at to know how wide it is there, in px, and from what alpha it shows.
const STRIP = 4;
const SHOWS = 96;

const isFilled = (element: Element): boolean =>
    getComputedStyle(element).backgroundColor !== CLEAR;

// From where to where a line is drawn halfway up its ink, from its start: an `r` is only its stem there.
const halfwayUp = (
    ink: CanvasRenderingContext2D,
    text: string,
    { width, rise }: { width: number; rise: number },
): [number, number] | undefined => {
    const { canvas, font } = ink;
    canvas.width = Math.ceil(width) + 2 * STRIP;
    canvas.height = STRIP;
    // A canvas forgets its font with its size.
    ink.font = font;
    ink.fillText(text, STRIP, STRIP / 2 + rise);
    const { data } = ink.getImageData(0, 0, canvas.width, STRIP);
    const shown = Array.from({ length: canvas.width }, (_, x) => x).filter(
        (x) =>
            Array.from({ length: STRIP }, (_, y) => y).some(
                (y) => (data[4 * (y * canvas.width + x) + 3] ?? 0) > SHOWS,
            ),
    );
    const [from] = shown;
    const to = shown.at(-1);
    return from === undefined || to === undefined
        ? undefined
        : [from - STRIP, to + 1 - STRIP];
};

// Where the text of an element is drawn, from the element's middle: its line box is taller, and an `o`
// lower than an `l`. Undefined when a background, its own or its face's, shows its whole box, or when it has no text.
export const inkOf = (element: HTMLElement): PieceSpec['ink'] => {
    const { fontFamily, fontSize, fontStyle, fontWeight } =
        getComputedStyle(element);
    if (isFilled(element) || [...element.children].some(isFilled)) {
        return undefined;
    }
    const text = element.textContent.trim();
    pen ??= document.createElement('canvas').getContext('2d', {
        willReadFrequently: true,
    });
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
        width,
    } = pen.measureText(text);
    const box = element.getBoundingClientRect();
    const middle = box.top + box.height / 2;
    const baseline = fontBoundingBoxAscent - middle;
    const sides =
        lines.length === 1
            ? halfwayUp(pen, text, {
                  width,
                  rise:
                      (actualBoundingBoxAscent - actualBoundingBoxDescent) / 2,
              })
            : undefined;
    const start = first.left - box.left - box.width / 2;
    return {
        top: first.top + baseline - actualBoundingBoxAscent,
        bottom: last.top + baseline + actualBoundingBoxDescent,
        ...(sides && { left: start + sides[0], right: start + sides[1] }),
    };
};
