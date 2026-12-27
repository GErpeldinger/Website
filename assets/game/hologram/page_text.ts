// The shaders read this many boxes (shaders/light.glsl).
const BOXES = 5;

// The box of an element in the page's frame, in CSS pixels. From its layout: the game moves pieces
// with transforms, and the picture dims where the text belongs, not where it was thrown.
const boxOf = (element: HTMLElement, frame: Element | null): number[] => {
    let [x, y] = [0, 0];
    let at: Element | null = element;
    while (at instanceof HTMLElement && at !== frame) {
        x += at.offsetLeft;
        y += at.offsetTop;
        at = at.offsetParent;
    }
    return [x, y, element.offsetWidth, element.offsetHeight];
};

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
