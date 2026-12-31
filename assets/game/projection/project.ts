import { atOnce } from './at_once';
import { Pen, type Picture } from './pen';
import type { Scene, SceneObject, Shape } from './scene';
import { drawFace } from './shapes/face';
import { drawGround } from './shapes/ground';
import { drawSign, drawText } from './shapes/lettering';
import { drawOpening } from './shapes/opening';
import {
    drawBox,
    drawGrille,
    drawPipe,
    drawRake,
    drawRing,
} from './shapes/parts';
import {
    drawBare,
    drawHedge,
    drawIvy,
    drawPine,
    drawPoplar,
} from './shapes/plants';
import { drawPole, drawWire } from './shapes/wire';
import { add, type Point, type Polygon } from './vector';

type Kind = Shape['kind'];
// A long one pauses now and then.
type Drawing<K extends Kind> = (
    pen: Pen,
    shape: Extract<Shape, { kind: K }> & { color: string },
    // The object's own place, and the scene around it.
    at: Point,
    scene: Scene,
) => void | Generator<void>;

const mirrored = ([x, y, z]: Point): Point => [-x, y, z];

// The shape as it is written, and its mirror image if it has one, in the object's place.
const placed = (
    points: readonly Point[],
    at: Point,
    mirror?: boolean,
): Point[][] =>
    [points, ...(mirror ? [points.map(mirrored)] : [])].map((side) =>
        side.map((point) => add(point, at)),
    );

const drawings: { [K in Kind]: Drawing<K> } = {
    line: (pen, { points, role, mirror }, at) => {
        for (const line of placed(points, at, mirror)) {
            pen.draw(line, role);
        }
    },
    face: (pen, { mirror, ...face }, at) => {
        for (const corners of placed(face.corners, at, mirror)) {
            drawFace(pen, { ...face, corners: corners as unknown as Polygon });
        }
    },
    opening: drawOpening,
    box: drawBox,
    rake: drawRake,
    ring: drawRing,
    pipe: drawPipe,
    pole: drawPole,
    wire: drawWire,
    grille: (pen, { rows, z }, at) => {
        drawGrille(pen, { rows, at: add(at, [0, 0, z]) });
    },
    text: drawText,
    sign: (pen, { text, box, z }, at) => {
        drawSign(pen, { text, box, at: add(at, [0, 0, z]) });
    },
    *pine(pen, { places, light }) {
        for (const place of places) {
            drawPine(pen, place, light);
            yield;
        }
    },
    *poplar(pen, { places, light }) {
        for (const place of places) {
            drawPoplar(pen, place, light);
            yield;
        }
    },
    *bare(pen, { places, light }) {
        for (const place of places) {
            drawBare(pen, place, light);
            yield;
        }
    },
    ivy: (pen, { places, ...look }) => {
        for (const place of places) {
            drawIvy(pen, place, look);
        }
    },
    hedge: drawHedge,
    ground: (pen, { sides, drive, color }, _at, { camera, road }) =>
        drawGround(pen, { sides, drive, color, camera, road }),
};

function* drawObject(
    pen: Pen,
    { name, color, at = [0, 0, 0], narrow = 0, shapes }: SceneObject,
    scene: Scene,
    isNarrow: boolean,
): Generator<void> {
    pen.start(name, isNarrow ? narrow : 0);
    for (const shape of shapes) {
        const own = shape.color ?? color;
        pen.dip(own);
        const draw = drawings[shape.kind] as Drawing<Kind>;
        yield* draw(pen, { ...shape, color: own }, at, scene) ?? [];
    }
}

// Turns a scene into what the projector draws, with pauses. `density` thins the dots on a small screen.
export function* projecting(
    scene: Scene,
    { density, narrow }: { density: number; narrow: boolean },
): Generator<void, Picture> {
    const pen = new Pen(scene.camera.eye, scene.floor, density, scene.colors);
    for (const object of scene.objects) {
        yield* drawObject(pen, object, scene, narrow);
    }
    return pen.picture();
}

// The same without a pause.
export const project = (...of: Parameters<typeof projecting>): Picture =>
    atOnce(projecting(...of));
