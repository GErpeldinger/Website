import { closed, segments } from '../vector';

export type Corner = readonly [x: number, y: number];

// The pixels whose middle is in a convex shape, one row at a time, from `left` and short of `right`. Two shapes
// that share an edge share no pixel.
export const fill = (
    corners: readonly Corner[],
    { wide, high }: { wide: number; high: number },
    row: (y: number, left: number, right: number) => void,
): void => {
    const ys = corners.map(([, y]) => y);
    const edges = segments(closed(corners));
    const last = Math.min(high, Math.ceil(Math.max(...ys)));
    for (
        let y = Math.max(0, Math.ceil(Math.min(...ys) - 0.5));
        y < last;
        y += 1
    ) {
        const middle = y + 0.5;
        let from = Infinity;
        let to = -Infinity;
        for (const [[x0, y0], [x1, y1]] of edges) {
            if (y0 <= middle !== y1 <= middle) {
                const x = x0 + ((x1 - x0) * (middle - y0)) / (y1 - y0);
                from = Math.min(from, x);
                to = Math.max(to, x);
            }
        }
        const left = Math.max(0, Math.ceil(from - 0.5));
        const right = Math.min(wide, Math.ceil(to - 0.5));
        if (left < right) {
            row(y, left, right);
        }
    }
};
