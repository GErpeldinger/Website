import {
    along,
    apart,
    isInSight,
    type Climber,
    type Deep,
    type Thing,
} from './sight';
import { clamp, segments } from './vector';
import type { View } from './view';

interface Span {
    from: number;
    to: number;
}

// Where along the road he leaves it, the nearest to where he would.
export const nearestDoor = (doors: readonly Span[], x: number): number =>
    doors
        .map(({ from, to }) => clamp(x, from, to))
        .reduce((one, other) =>
            Math.abs(other - x) < Math.abs(one - x) ? other : one,
        );

// How he goes from the road to a point of the garden: where he leaves the road, then where he turns, up to there.
export interface Route {
    from: Span[];
    path: [Deep, ...Deep[]];
}

// What is in the garden: its things, which may not hide him, and the boxes by the road, which may.
export interface Garden {
    things: readonly Thing[];
    boxes: readonly Thing[];
}

// He looks for room this often along the road, in px.
const EVERY = 10;
// He turns this far off a corner, so as not to touch it.
const OFF = 1;
// On a low phone a box touches what is behind it: he squeezes between them by this much, and looks no less before it.
const SQUEEZE = 6;

// What he may not walk on: `half` of him on each side, and `deep` before and behind.
const roomOf = (
    { takes: { left, right, top, bottom } }: Thing,
    half: number,
    deep: number,
): Thing['takes'] => ({
    left: left - half,
    right: right + half,
    top: top - deep,
    bottom: bottom + deep,
});

const isIn = (
    { x, z }: Deep,
    { left, right, top, bottom }: Thing['takes'],
): boolean => x > left && x < right && z > top && z < bottom;

const lengthOf = (path: readonly Deep[]): number =>
    segments(path).reduce((sum, [from, to]) => sum + apart(from, to), 0);

// Who walks there, among what he may not walk on and what may not hide him.
class Walker {
    readonly #rooms: readonly Thing['takes'][];
    readonly #things: readonly Thing[];
    readonly #view: View;
    readonly #climber: Climber;

    constructor(
        rooms: readonly Thing['takes'][],
        things: readonly Thing[],
        view: View,
        climber: Climber,
    ) {
        this.#rooms = rooms;
        this.#things = things;
        this.#view = view;
        this.#climber = climber;
    }

    goes(from: Deep, to: Deep): boolean {
        return (
            along(from, to).every((at) =>
                this.#rooms.every((room) => !isIn(at, room)),
            ) && isInSight([from, to], this.#things, this.#view, this.#climber)
        );
    }

    // Where along the road he can go straight there from.
    doorsTo(to: Deep): Span[] {
        const doors: Span[] = [];
        const half = this.#climber.wide / 2;
        let open: Span | undefined;
        // Stryker disable next-line ArithmeticOperator: he goes nowhere from out of the page
        for (let x = half; x <= this.#view.width - half; x += EVERY) {
            if (!this.goes({ x, y: to.y, z: 0 }, to)) {
                open = undefined;
            } else if (open) {
                open.to = x;
            } else {
                open = { from: x, to: x };
                doors.push(open);
            }
        }
        return doors;
    }

    // Where he can turn on his way there: at the corners of what he may not walk on.
    corners({ y }: Deep): Deep[] {
        return this.#rooms.flatMap(({ left, right, top, bottom }) =>
            [left - OFF, right + OFF].flatMap((x) =>
                [top - OFF, bottom + OFF].map((z) => ({ x, y, z })),
            ),
        );
    }
}

// The way there with the fewest turns, and the shortest of these.
const roundTo = (to: Deep, walker: Walker): Route | undefined => {
    let corners = walker.corners(to);
    let paths: Route['path'][] = [[to]];
    while (paths.length > 0) {
        const [route] = paths
            .map((path) => ({ path, from: walker.doorsTo(path[0]) }))
            .filter(({ from }) => from.length > 0)
            .sort((a, b) => lengthOf(a.path) - lengthOf(b.path));
        if (route) {
            return route;
        }
        paths = paths.flatMap((path) =>
            corners
                .filter((corner) => walker.goes(corner, path[0]))
                .map((corner): Route['path'] => [corner, ...path]),
        );
        const reached = new Set(paths.map(([first]) => first));
        corners = corners.filter((corner) => !reached.has(corner));
    }
    return undefined;
};

// The way there from the road, past what is on the floor and not behind it: straight ahead, or round the boxes where
// they are all that is in his way. He passes right behind them, as he is no thicker than his picture.
export const routeTo = (
    to: Deep,
    { things, boxes }: Garden,
    view: View,
    climber: Climber,
): Route | undefined => {
    const half = climber.wide / 2;
    const among = (
        rooms: readonly Thing['takes'][],
        hiding: readonly Thing[],
    ): Walker => new Walker(rooms, hiding, view, climber);
    const beside = things.map((thing) => roomOf(thing, half, half));
    const behind = boxes.map((box) => roomOf(box, half, 0));
    if (among(beside, things).doorsTo(to).length === 0) {
        return undefined;
    }
    const from = among([...beside, ...behind], things).doorsTo(to);
    if (from.length > 0) {
        return { from, path: [to] };
    }
    const further = things.map(({ near, takes, hides }) => ({
        near: near + SQUEEZE,
        takes: { ...takes, top: takes.top + SQUEEZE },
        hides,
    }));
    const between = further.map((thing) => roomOf(thing, half, 0));
    return roundTo(to, among([...between, ...behind], further));
};
