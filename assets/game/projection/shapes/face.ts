import { materials, type Surface } from '../materials';
import { WARM_AT_NIGHT, type Pen } from '../pen';
import type { Face } from '../scene';
import {
    add,
    between,
    clamp,
    dot,
    lerp,
    scale,
    segments,
    closed,
    steps,
    subtract,
    unit,
    type Point,
    type Polygon,
} from '../vector';

// A surface seen flat: (u, v) metres along its first edge and across it.
interface Plane {
    at: (u: number, v: number) => Point;
    inside: (u: number, v: number) => boolean;
    left: number;
    right: number;
    top: number;
}

// Rounding must not push a point out of the edge it is on.
const EDGE = 1e-9;

const planeOf = (corners: Polygon): Plane => {
    const [origin, second] = corners;
    const last = subtract(
        corners.reduce((_, corner) => corner),
        origin,
    );
    const along = unit(subtract(second, origin));
    const across = unit(subtract(last, scale(along, dot(last, along))));
    const flat = corners.map((corner) => {
        const from = subtract(corner, origin);
        return [dot(from, along), dot(from, across)] as const;
    });
    const edges = segments(closed(flat));
    const us = flat.map(([u]) => u);
    return {
        at: (u, v) => add(origin, add(scale(along, u), scale(across, v))),
        // The first edge is at the bottom, so the inside is on the left of every edge.
        inside: (u, v) =>
            edges.every(([[u0, v0], [u1, v1]]) =>
                between(
                    (u1 - u0) * (v - v0) - (v1 - v0) * (u - u0),
                    -EDGE,
                    Infinity,
                ),
            ),
        left: Math.min(...us),
        right: Math.max(...us),
        top: Math.max(...flat.map(([, v]) => v)),
    };
};

// Closer surfaces take a finer screen, so that the dots stay as far apart on the page.
const FULL_PITCH_FROM = 16;

const screenOf = (
    pen: Pen,
    { corners, holes = [], tone: strength = 1 }: Face,
    { screen, lit, plaster }: Surface,
): void => {
    if (!screen) {
        return;
    }
    const plane = planeOf(corners);
    const depth = (corners[0][2] - pen.eye[2]) / FULL_PITCH_FROM;
    const pitch =
        (screen.pitch * clamp(depth, 0.3, 1)) /
        Math.sqrt(pen.density) /
        // Two screens in one, blue and tinted, dot by dot: as many dots as both, evenly spread.
        // One over the other would crowd each row, and the wall would show stripes.
        (plaster ? Math.SQRT2 : 1);
    // Its dots are a little off, too: in line, they would beat with the pixels of the screen.
    const off = plaster ? 0.4 : 0;
    const shaken = (value: number): number =>
        value + (pen.roll() - 0.5) * off * pitch;
    let odd = false;
    for (const down of steps(pitch / 2, plane.top, pitch * 0.87)) {
        odd = !odd;
        let hinted = odd;
        for (const along of steps(
            plane.left + (odd ? 0 : pitch / 2),
            plane.right,
            pitch,
        )) {
            hinted = !hinted;
            const u = shaken(along);
            const v = shaken(down);
            const at = plane.at(u, v);
            const [x, y] = at;
            if (
                !plane.inside(u, v) ||
                holes.some(
                    ([left, bottom, right, top]) =>
                        between(x, left, right) && between(y, bottom, top),
                )
            ) {
                continue;
            }
            const tone = screen.tone(u, v, y) * strength;
            if (plaster && hinted) {
                pen.hint(at, 1 + 1.6 * tone, 0.3 + 1.1 * tone);
            } else {
                pen.dot(
                    at,
                    0.8 + 1.5 * tone,
                    0.2 + 0.85 * tone,
                    Math.min(1, 0.2 + 0.8 * tone) + (lit ? WARM_AT_NIGHT : 0),
                );
            }
        }
    }
};

const TILE = { width: 0.235, row: 0.37, sag: 0.13, strokes: 4 };

// Rows of scallops parallel to the eaves, joined by the sides of the tiles.
const tiles = (pen: Pen, { corners }: Face): void => {
    const { at, inside, left, right, top } = planeOf(corners);
    const { width, row, sag, strokes } = TILE;
    for (const v of steps(0.05, top, row)) {
        for (const u of steps(Math.ceil(left / width) * width, right, width)) {
            if (!inside(u, v) || !inside(u + width, v)) {
                continue;
            }
            const bright = lerp(0.4, 0.68, pen.roll());
            const scallop = [...steps(0, strokes + 1, 1)].map((i) => {
                const t = i / strokes;
                return at(u + t * width, v + sag * (1 - Math.sin(Math.PI * t)));
            });
            for (const [from, to] of segments(scallop)) {
                pen.line(from, to, [0.9, bright, 0.62]);
            }
            if (inside(u, v + row)) {
                pen.line(at(u, v + sag), at(u, v + row), [0.7, 0.28, 0.4]);
            }
        }
    }
};

export const drawFace = (pen: Pen, face: Face): void => {
    const surface = materials[face.material];
    const { fill, lit, behind = 0 } = surface;
    pen.cover(
        face.corners.map((corner) =>
            subtract(corner, [0, 0, behind]),
        ) as unknown as Polygon,
        (lit ? -fill : fill) * (face.tone ?? 1),
    );
    if (face.material === 'tile') {
        tiles(pen, face);
    } else {
        screenOf(pen, face, surface);
    }
};
