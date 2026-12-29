import type { Eye, Roof } from '../ports/scenery';
import {
    MONKEY_HEIGHT,
    MONKEY_WIDTH,
    type Bounds,
    type Backdrop,
} from './bodies';
import { clamp } from './holds';
import { placesOn, type Place } from './places';
import {
    gripOn,
    INK,
    railsOf,
    type Grip,
    type Ledge,
    type Rail,
} from './rails';
import { ARMS } from './strokes';
import { roofEdges } from './roof_edges';
import type { RoofWay } from './roof_way';

// From his soles to his hands, both arms up.
export const TALL = MONKEY_HEIGHT / 2 + ARMS;

export interface Span {
    readonly from: number;
    readonly to: number;
}

// Where his feet go along an edge, and where he can stay there, covering nothing.
export interface Feet extends Span {
    readonly at: (x: number) => number;
    readonly rests: readonly Span[];
}

// Where the middle of his hands goes along it.
export interface Hands extends Span {
    readonly at: (x: number) => number;
    readonly grip: (x: number) => Grip;
}

export interface RoofEdge {
    readonly index: number;
    readonly roof: Roof;
    readonly eye: Eye;
    readonly way: RoofWay;
}

// A line of the place he can use: the letters of a word, a photo, the top of the board, the road.
export interface Edge {
    // A roof of the picture, behind the page: he gets there by its pipe, and out of it by a leap.
    readonly roof?: RoofEdge;
    readonly hands?: Hands;
    readonly feet?: Feet;
}

// Its ink is no further under his soles than his hands can feel.
const isAlong = (hands: Hands, feet: Place): boolean =>
    Math.abs(
        hands.at(hands.from) - feet.at(clamp(hands.from, feet.from, feet.to)),
    ) <= INK;

// The rail at `x` of a line of them, or the nearest one.
const railAt = (line: readonly Rail[], x: number): Rail | undefined => {
    const off = ({ from, to }: Rail): number =>
        Math.abs(clamp(x, from, to) - x);
    return line.reduce<Rail | undefined>(
        (best, rail) => (best && off(best) <= off(rail) ? best : rail),
        undefined,
    );
};

// He is in the page, and his hands on the first and the last of them.
const handsOn = (
    line: readonly Rail[],
    all: readonly Rail[],
    width: number,
): Hands | undefined => {
    const from = Math.max(
        MONKEY_WIDTH / 2,
        Math.min(...line.map((rail) => rail.from)),
    );
    const to = Math.min(
        width - MONKEY_WIDTH / 2,
        Math.max(...line.map((rail) => rail.to)),
    );
    // Between two letters, on the nearest one.
    const on = (x: number): { id: number; at: { x: number; y: number } } => {
        const rail = railAt(line, x);
        const there = rail ? clamp(x, rail.from, rail.to) : x;
        return {
            id: rail?.id ?? 0,
            at: { x: there, y: rail?.at(there) ?? Infinity },
        };
    };
    const grips = new Map<number, Grip>();
    return from <= to
        ? {
              from,
              to,
              at: (x): number => on(x).at.y,
              // Asked over and over as the ways are worked out.
              grip: (x): Grip => {
                  const known = grips.get(x);
                  if (known) {
                      return known;
                  }
                  const { id, at } = on(x);
                  const grip = gripOn(all, id, at);
                  grips.set(x, grip);
                  return grip;
              },
          }
        : undefined;
};

// What he can use there: the lines of the page as its pieces hang, the roofs of the picture, and the road.
export const edgesOf = (
    ledges: readonly Ledge[],
    solid: readonly Pick<Ledge, 'body'>[],
    { width, floor }: Bounds,
    { roofs, texts }: Backdrop,
): { edges: Edge[]; road: Edge & { feet: Feet }; rails: Rail[] } => {
    const zones = [...solid.map(({ body }) => body.bounds), ...texts];
    const rails = railsOf(ledges);
    const left = new Set(rails);
    const lines = placesOn(ledges, zones, { width }).map((place): Edge => {
        const line = rails.filter(({ id }) => place.on.has(id));
        for (const rail of line) {
            left.delete(rail);
        }
        const hands = handsOn(line, rails, width);
        return {
            feet: place,
            ...(hands && isAlong(hands, place) && { hands }),
        };
    });
    const others = [...left].flatMap((rail): Edge[] => {
        const hands = handsOn([rail], rails, width);
        return hands ? [{ hands }] : [];
    });
    const road = {
        feet: {
            at: (): number => floor,
            from: MONKEY_WIDTH / 2,
            to: width - MONKEY_WIDTH / 2,
            rests: [],
        },
    };
    return {
        edges: [...lines, ...others, ...roofEdges(roofs, zones)],
        road,
        rails,
    };
};
