import type { Point as PagePoint } from '../../events/game_events';
import { land } from '../../projection/land';
import type { Line, Pole, Scene, Wire } from '../../projection/scene';
import { alongWire } from '../../projection/shapes/wire';
import { add, clamp, lerp, type Point } from '../../projection/vector';
import type { View } from '../../projection/view';
import data from './line.json';

// The way of a jolt on the page: up the pole, then along the wire to the left, out of the page.
export interface Course {
    points: readonly (PagePoint & { far: number })[];
    // How far the top of the pole is on it, and how long it is, in px.
    top: number;
    long: number;
}

// Where a jolt comes from: the box at the foot of the pole, or the far end of the wire.
export type Origin = 'box' | 'edge';

const PARTS = 60;
// It goes on until this far out of the page, in px.
const OUT = 20;

interface Parts {
    pole: Pole;
    wire: Wire;
    on: (point: Point) => ReturnType<typeof land>;
}

// The pole and the wire of the scene, and where their points land on the page.
const partsOf = (scene: Scene, { object }: Line, view: View): Parts => {
    const { narrow = 0, shapes = [] } =
        scene.objects.find(({ name }) => name === object) ?? {};
    const pole = shapes.find((shape) => shape.kind === 'pole');
    const wire = shapes.find((shape) => shape.kind === 'wire');
    if (!pole || !wire) {
        throw new Error(`"${object}" has no pole or no wire.`);
    }
    const aside: Point = [view.narrow ? narrow : 0, 0, 0];
    return {
        pole,
        wire,
        on: (point) => land(add(point, aside), scene.camera, view),
    };
};

// `foot` is where the pole comes out from behind the boxes.
export const courseOf = (
    scene: Scene,
    line: Line,
    view: View,
    foot: number,
): Course => {
    const { pole, wire, on } = partsOf(scene, line, view);
    const low = on(pole.foot);
    const points = [{ x: low.x, y: Math.min(low.y, foot), far: 0 }];
    for (let i = 0; i <= PARTS; i += 1) {
        const last = points.at(-1) as Course['points'][number];
        if (last.x < -OUT) {
            break;
        }
        const { x, y } = on(alongWire(wire, i / PARTS));
        points.push({
            x,
            y,
            far: last.far + Math.hypot(x - last.x, y - last.y),
        });
    }
    return {
        points,
        top: points[1]?.far ?? 0,
        long: points.at(-1)?.far ?? 0,
    };
};

const between = (
    { points }: Course,
    isPast: (point: Course['points'][number]) => boolean,
): readonly [Course['points'][number], Course['points'][number]] => {
    const next = Math.max(1, points.findIndex(isPast));
    return points.slice(next - 1, next + 1) as [
        Course['points'][number],
        Course['points'][number],
    ];
};

// The point that far along it.
export const placeOn = (course: Course, far: number): PagePoint => {
    const at = clamp(far, 0, course.long);
    const [from, to] = between(course, (point) => point.far >= at);
    const part = (at - from.far) / (to.far - from.far);
    return { x: lerp(from.x, to.x, part), y: lerp(from.y, to.y, part) };
};

// How far along it the wire passes there, which is at the left of the pole: its end at most.
export const farAt = (course: Course, x: number): number => {
    const at = Math.max(x, placeOn(course, course.long).x);
    const [from, to] = between(course, (point) => point.x <= at);
    return lerp(from.far, to.far, (at - from.x) / (to.x - from.x));
};

// Where the birds sit on the page, and how many pixels a metre takes there.
export const seatsOf = (
    scene: Scene,
    line: Line,
    view: View,
): (PagePoint & { metre: number })[] => {
    const { wire, on } = partsOf(scene, line, view);
    const [start] = wire.from;
    return line.seats.map((seat) => {
        const part = (seat - start) / (wire.to[0] - start);
        const { x, y, depth } = on(alongWire(wire, part));
        return { x, y, metre: view.focal / depth };
    });
};

// Where each figure stands, at the left of the birds. Where they leave it no room, it stands over
// them, short of the trees at the page's right edge.
export const stationsOf = (
    course: Course,
    seats: ReturnType<typeof seatsOf>,
    count: number,
    { width }: View,
): (PagePoint & { far: number })[] => {
    const { least, most, margin, trees } = data.figure;
    const first = Math.min(...seats.map(({ x }) => x));
    const step = Math.min(
        clamp((first - 2 * margin) / count, least, most),
        (width - margin - trees) / count,
    );
    const over = data.bird.high * (seats[0]?.metre ?? 0);
    return Array.from({ length: count }, (_, i) => {
        const x = margin + step * (i + 0.5);
        const far = farAt(course, x);
        const isOver = x + step / 2 > first;
        return { x, y: placeOn(course, far).y - (isOver ? over : 0), far };
    });
};

const LASTS = data.jolt.lasts;

// When a jolt that leaves from there passes that point, in ms.
export const passesAt = ({ long }: Course, from: Origin, far: number): number =>
    ((from === 'box' ? far : long - far) / long) * LASTS;

// What of the course a jolt lights at that moment: from its tail to its head. Nothing once it is over.
export const litAt = (
    { long, top }: Course,
    from: Origin,
    time: number,
): readonly [tail: number, head: number] | undefined => {
    const { tail } = data.jolt;
    const gone = (time / LASTS) * long;
    const [start, end, way] = from === 'box' ? [0, long, 1] : [long, top, -1];
    const reach = Math.abs(end - start);
    return gone - tail > reach
        ? undefined
        : [
              start + way * Math.max(0, gone - tail),
              start + way * Math.min(gone, reach),
          ];
};
