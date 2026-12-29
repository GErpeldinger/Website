import type { Eye, Roof, Roofs } from '../ports/scenery';
import { MONKEY_HEIGHT, MONKEY_WIDTH, type Zone } from './bodies';
import type { Edge, Span } from './edges';
import { HIPS } from './seat';
import { idOf, pointAt, RoofWay, seenFrom, sizeAt, spanOf } from './roof_way';

// He looks for room this often along a roof, in px of the road, and sits where it is as high under each hip.
const EVERY = 6;
const LEVEL = 6;
// Seen over a text or under it, he would be in its way from this near, in px of the page.
const APART = 2;

const isClear = (
    roof: Roof,
    eye: Eye,
    x: number,
    zones: readonly Zone[],
): boolean => {
    const at = pointAt(roof.line, x);
    const size = sizeAt(at.z, eye);
    const { x: middle, y: soles } = seenFrom(eye, at);
    const half = (MONKEY_WIDTH / 2) * size + APART;
    const head = soles - MONKEY_HEIGHT * size - APART;
    return (
        head >= 0 &&
        middle >= half &&
        zones.every(
            ({ min, max }) =>
                min.x >= middle + half ||
                max.x <= middle - half ||
                min.y >= soles ||
                max.y <= head,
        )
    );
};

// The parts of a roof he covers nothing on, `level` ones or not.
const clearOn = (
    roof: Roof,
    eye: Eye,
    { from, to }: Span,
    zones: readonly Zone[],
    level: boolean,
): Span[] => {
    const rests: { from: number; to: number }[] = [];
    let open: { from: number; to: number } | undefined;
    const height = (x: number): number => pointAt(roof.line, x).y;
    for (let x = from; x <= to; x += EVERY) {
        const isLevel =
            !level || Math.abs(height(x - HIPS) - height(x + HIPS)) <= LEVEL;
        if (!isLevel || !isClear(roof, eye, x, zones)) {
            open = undefined;
        } else if (open) {
            open.to = x;
        } else {
            open = { from: x, to: x };
            rests.push(open);
        }
    }
    return rests;
};

// Where he can sit on a roof: up on its ridge, or on its slope when the page is over that.
const restsOn = (...on: [Roof, Eye, Span, readonly Zone[]]): Span[] => {
    const ridge = clearOn(...on, true);
    return ridge.length > 0 ? ridge : clearOn(...on, false);
};

// The roofs of the picture as lines he can stand on, in the pixels of the road.
export const roofEdges = (
    roofs: Roofs | undefined,
    zones: readonly Zone[],
): Edge[] => {
    const known = new Map<Roof['line'], Span[]>();
    const restsAlong = (roof: Roof, eye: Eye, span: Span): Span[] => {
        const rests = known.get(roof.line) ?? restsOn(roof, eye, span, zones);
        known.set(roof.line, rests);
        return rests;
    };
    return roofs
        ? roofs.all.map((roof) => {
              const span = spanOf(roof);
              return {
                  roof: {
                      id: idOf(roof),
                      roof,
                      eye: roofs.eye,
                      way: new RoofWay(roof, roofs.eye, 0),
                  },
                  feet: {
                      ...span,
                      at: (x): number => pointAt(roof.line, x).y,
                      rests: restsAlong(roof, roofs.eye, span),
                  },
              };
          })
        : [];
};
