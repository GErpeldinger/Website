import { clamp } from '../projection/vector';
import type { Box, Taken } from './line/room';

// The shaders read this many boxes (shaders/light.glsl).
const BOXES = 5;

// The box of an element in the page's frame, in CSS pixels. From its layout: the game moves pieces
// with transforms, and the picture dims where the text belongs, not where it was thrown.
export const boxOf = (
    element: HTMLElement,
    frame: Element | null,
): number[] => {
    let [x, y] = [0, 0];
    let at: Element | null = element;
    while (at instanceof HTMLElement && at !== frame) {
        x += at.offsetLeft;
        y += at.offsetTop;
        at = at.offsetParent;
    }
    return [x, y, element.offsetWidth, element.offsetHeight];
};

// The same box as the stylesheet moves it, which its layout doesn't tell: the row of cards is centred on a
// point. Next to its own parent, as a blast shakes both.
export const placeOf = (
    element: HTMLElement,
    frame: Element | null,
): number[] => {
    const { offsetParent } = element;
    const [x = 0, y = 0] =
        offsetParent instanceof HTMLElement ? boxOf(offsetParent, frame) : [];
    const own = element.getBoundingClientRect();
    const { left, top } = offsetParent?.getBoundingClientRect() ?? {
        left: 0,
        top: 0,
    };
    return [x + own.left - left, y + own.top - top, own.width, own.height];
};

export const sidesOf = ([
    left = 0,
    top = 0,
    width = 0,
    height = 0,
]: readonly number[]): Box => ({
    left,
    top,
    right: left + width,
    bottom: top + height,
});

// What the page has that the power line keeps clear of: its text, and what may open by its `data-clear`.
export const takenBy = (
    texts: readonly HTMLElement[],
    clear: readonly HTMLElement[],
    frame: Element | null,
): Taken[] => [
    ...texts.map((text) => ({ ...sidesOf(boxOf(text, frame)), opens: 0 })),
    ...clear.map((element) => ({
        ...sidesOf(placeOf(element, frame)),
        opens: Number(element.dataset.clear),
    })),
];

// Where the text is, as x, y, width and height, one after the other, for the first BOXES of them. The
// boxes left are empty.
export const quietOf = (
    texts: readonly HTMLElement[],
    frame: Element | null,
): number[] =>
    [
        ...texts.flatMap((text) => boxOf(text, frame)),
        ...Array<number>(BOXES * 4).fill(0),
    ].slice(0, BOXES * 4);

// How far around the text the light fades (shaders/light.glsl).
const FADE = 46;

// What is left of the light at a point of the page, from 1 down to `least` behind the text: `quietAt` of
// the shaders, for what the page draws over the picture.
export const quietAt = (
    boxes: readonly number[],
    least: number,
    { x, y }: Readonly<{ x: number; y: number }>,
): number => {
    // One box for four numbers.
    const nears = boxes.map((left, i) => {
        const [top = 0, width = 0, height = 0] = boxes.slice(i + 1);
        if (i % 4 !== 0 || width === 0) {
            return 0;
        }
        const away = Math.hypot(
            Math.max(left - x, x - left - width, 0),
            Math.max(top - y, y - top - height, 0),
        );
        const t = clamp(away / FADE, 0, 1);
        return 1 - t * t * (3 - 2 * t);
    });
    return 1 + (least - 1) * Math.max(...nears);
};
