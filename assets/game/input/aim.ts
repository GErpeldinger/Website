import type { Point } from '../events/game_events';

// What the visitor sees of the page, in page coordinates: the scroll and the window's size.
export interface View {
    x: number;
    y: number;
    width: number;
    height: number;
}

// Where a keyboard tool lands: the centre, among `centres`, that is nearest the middle of the
// view and inside it, or the middle itself when none is. (The middle of the screen is often
// the empty gap between columns.)
export const aimAt = (view: View, centres: readonly Point[]): Point => {
    const middle = { x: view.x + view.width / 2, y: view.y + view.height / 2 };
    let best = middle;
    let bestDistance = Infinity;
    for (const centre of centres) {
        const inside =
            centre.x >= view.x &&
            centre.x <= view.x + view.width &&
            centre.y >= view.y &&
            centre.y <= view.y + view.height;
        const distance = Math.hypot(centre.x - middle.x, centre.y - middle.y);
        if (inside && distance < bestDistance) {
            best = centre;
            bestDistance = distance;
        }
    }
    return best;
};
