import { MONKEY_HEIGHT, MONKEY_WIDTH, type Bounds, type Zone } from './bodies';
import type { Edge } from './holds';
import { HIPS } from './seat';

// Where he can stand up in the page.
export interface Place {
    // The pieces it is made of.
    on: ReadonlySet<number>;
    // Where his middle can be, and how high his soles are there.
    from: number;
    to: number;
    at: (x: number) => number;
    // Where he can stay, covering nothing.
    rests: readonly Span[];
}

export interface Span {
    from: number;
    to: number;
}

interface Run extends Span {
    y: number;
    on: Set<number>;
}

interface Top extends Edge {
    readonly id: number;
}

// Two letters of a line are this near one another, and as high.
const SEAM = 2;
// What leans more has no flat top to stand on.
const FLAT = 0.02;
// On a disc, his hips are as high as his soles this near its middle.
const CROWN = 14;
// Seated, he is lower by the rest of his height: his head is then under the top of the page.
const HEAD = 46;
// He only stays where all of him is in the page, his hair too.
const WHOLE = 76;
// Standing on a line, he touches the one under it.
const TOUCH = 1;

// His hips are this far from its ends, whose corners are round.
export const EDGE = HIPS + 3;

const fits = ({ from, to }: Span): boolean => to >= from;

// The top edges he could stand on, those of a line joined.
const runsOn = (edges: readonly Top[]): Run[] => {
    const tops = edges
        .filter(({ body }) => Math.abs(Math.sin(body.angle)) < FLAT)
        .map(({ id, body: { bounds, position }, traits }) =>
            traits.round
                ? {
                      id,
                      y: bounds.min.y,
                      from: position.x - CROWN - EDGE,
                      to: position.x + CROWN + EDGE,
                  }
                : {
                      id,
                      y: bounds.min.y,
                      from: bounds.min.x,
                      to: bounds.max.x,
                  },
        )
        .sort((a, b) => a.from - b.from);
    const runs: Run[] = [];
    for (const top of tops) {
        const run = runs.find(
            ({ y, to }) =>
                Math.abs(y - top.y) <= SEAM && Math.abs(top.from - to) <= SEAM,
        );
        if (run) {
            run.to = top.to;
            run.on.add(top.id);
        } else {
            const { id, ...span } = top;
            runs.push({ ...span, on: new Set([id]) });
        }
    }
    return runs.map(({ y, on, from, to }) => ({
        y,
        on,
        from: from + EDGE,
        to: to - EDGE,
    }));
};

// What is left of a place where he would cover a piece.
const clearOf = (y: number, place: Span, { min, max }: Zone): Span[] =>
    min.y < y - TOUCH && max.y > y - MONKEY_HEIGHT + TOUCH
        ? [
              {
                  from: place.from,
                  to: Math.min(place.to, min.x - MONKEY_WIDTH / 2),
              },
              {
                  from: Math.max(place.from, max.x + MONKEY_WIDTH / 2),
                  to: place.to,
              },
          ].filter(fits)
        : [place];

// Where he can stand up in the page: on top of `edges`, in front of what is there, his head in sight once he
// sits. He only stays where he covers none of the `solid` pieces.
export const placesOn = (
    edges: readonly Top[],
    solid: readonly Zone[],
    { width }: Pick<Bounds, 'width'>,
): Place[] =>
    runsOn(edges)
        .filter(({ y }) => y >= HEAD)
        .map(({ y, on, from, to }) => ({
            y,
            on,
            from: Math.max(from, MONKEY_WIDTH / 2),
            to: Math.min(to, width - MONKEY_WIDTH / 2),
        }))
        .filter(fits)
        .map(({ y, on, from, to }) => ({
            on,
            from,
            to,
            at: () => y,
            rests: solid.reduce(
                (left, zone) => left.flatMap((span) => clearOf(y, span, zone)),
                y >= WHOLE ? [{ from, to }] : [],
            ),
        }));
