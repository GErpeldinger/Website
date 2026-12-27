// In px per ms²: 1.5 times the page's, so that a piece has weight and nobody waits for it.
const GRAVITY = 0.0015;
// An arc goes this far over the higher of its two ends.
const CLEARANCE = 40;

const apex = (from: number, to: number): number =>
    Math.min(from, to) - CLEARANCE;

const fallTime = (height: number): number => Math.sqrt((2 * height) / GRAVITY);

// How long a piece thrown up from one y takes to fall into place at the other, in ms.
export const arcTime = (from: number, to: number): number => {
    const top = apex(from, to);
    return fallTime(from - top) + fallTime(to - top);
};

// Its y, `ms` after it left.
export const arcHeight = (from: number, to: number, ms: number): number => {
    const top = apex(from, to);
    const sinceTop = ms - fallTime(from - top);
    return top + (GRAVITY * sinceTop * sinceTop) / 2;
};
