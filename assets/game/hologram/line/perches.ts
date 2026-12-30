import { land } from '../../projection/land';
import type { Line, Scene } from '../../projection/scene';
import type { View } from '../../projection/view';
import { aroundBirds } from './places';
import { meets, type Box } from './room';
import type { Seat } from './trips';

interface Room {
    // What the page has there.
    taken: readonly Box[];
    // How long a metre is on the wire: a bird that sits nearer is drawn no larger than there.
    most: number;
}

// Where a swallow can sit away from the wire: the perches of the scene that this page shows, clear of what it
// has there. Each keeps its rank, with nothing where it can't be used.
export const perchesOf = (
    { camera }: Pick<Scene, 'camera'>,
    { perches }: Pick<Line, 'perches'>,
    view: View,
    { taken, most }: Room,
): (Seat | undefined)[] =>
    perches.map(({ at: [x, y, z], narrow = 0, hangs = 1 }) => {
        const at = land([x + (view.narrow ? narrow : 0), y, z], camera, view);
        const metre = Math.min(view.focal / at.depth, most);
        const seat = { x: at.x, y: at.y, metre, hangs };
        const box = aroundBirds([seat]);
        const isClear =
            box.left >= 0 &&
            box.right <= view.width &&
            box.top >= 0 &&
            !taken.some((each) => meets(box, each));
        return isClear ? seat : undefined;
    });

export const beyondOf = (
    { camera }: Pick<Scene, 'camera'>,
    { beyond }: Pick<Line, 'beyond'>,
    view: View,
): Seat[] =>
    beyond.map((point) => {
        const { x, y, depth } = land(point, camera, view);
        return { x, y, metre: view.focal / depth };
    });
