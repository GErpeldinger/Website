import type { Deep, Roof, WayLink } from '../ports/scenery';
import type { Pace } from '../ports/monkey';
import { MONKEY_HEIGHT } from './bodies';
import { hopTo } from './bound';
import { clamp } from './holds';
import { shinUp } from './shin';
import {
    leapTo,
    pullUp,
    reachFor,
    type Grasp,
    type Posture,
    type Stroke,
} from './strokes';

// In px of the road per step: in the garden, up a pipe and along an edge, and what is left of the time of a
// move onto it.
export const PACES: Record<
    Pace,
    Record<'garden' | 'pipe' | 'roof' | 'move', number>
> = {
    walk: { garden: 5, pipe: 2.4, roof: 3, move: 1 },
    run: { garden: 15, pipe: 5, roof: 9, move: 0.7 },
    chase: { garden: 15, pipe: 5, roof: 9, move: 0.7 },
};
const HAND = 10;
const SOLES = MONKEY_HEIGHT / 2;
// He gathers himself for this many steps before he leaps from there.
const GATHERS = 26;

// How he is on the way, in the pixels of the road, and how far behind it.
export interface Stage {
    readonly soles: Deep;
    readonly walks: boolean;
    // By his hands and his feet.
    readonly posture?: Posture;
}

// A part of a way, from 0 to 1.
export interface Leg {
    readonly steps: (pace: Pace) => number;
    readonly at: (part: number) => Stage;
    // What of the scene he stands on at its end.
    readonly on?: string;
}

export const mix = (from: number, to: number, part: number): number =>
    from + (to - from) * part;

export const between = (from: Deep, to: Deep, part: number): Deep => ({
    x: mix(from.x, to.x, part),
    y: mix(from.y, to.y, part),
    z: mix(from.z, to.z, part),
});

// The point of a line that goes from left to right at `x`, or its end.
export const pointAt = (line: readonly Deep[], x: number): Deep => {
    for (const [index, to] of line.entries()) {
        const from = line[index - 1];
        if (from && x <= to.x) {
            return between(
                from,
                to,
                clamp((x - from.x) / (to.x - from.x || 1), 0, 1),
            );
        }
    }
    return line.at(-1) ?? { x, y: Infinity, z: 0 };
};

// Towards us or away more than along the page.
const isDeep = (line: readonly Deep[]): boolean => {
    const [first, last] = [line[0], line.at(-1)];
    return (
        first !== undefined &&
        last !== undefined &&
        Math.abs(last.z - first.z) > Math.abs(last.x - first.x)
    );
};

// Both hands on an edge. One that goes away from us is held at one point of it.
const graspOf = (line: readonly Deep[], { x, y }: Deep): Grasp => {
    const hand = (at: number): { x: number; y: number } => ({
        x: at,
        y: isDeep(line) ? y : pointAt(line, at).y,
    });
    return { at: { x, y }, hands: [hand(x - HAND), hand(x + HAND)] };
};

const staged = (posture: Posture, z: number): Stage => ({
    soles: { x: posture.at.x, y: posture.at.y + SOLES, z },
    walks: false,
    posture,
});

const still = (at: Deep): Leg => ({
    steps: (): number => 1,
    at: (): Stage => ({ soles: at, walks: true }),
});

const upPipe = ({
    pipe,
    line,
    to,
}: Extract<WayLink, { kind: 'pipe' }>): Leg[] => {
    const shin = shinUp(pipe);
    const z = pipe[0]?.z ?? 0;
    const edge = graspOf(line, to);
    const isRight =
        Math.abs(to.x - (line.at(-1)?.x ?? 0)) <
        Math.abs(to.x - (line[0]?.x ?? 0));
    const reach = reachFor(shin.top, edge, isRight);
    const pull = pullUp(edge, to, 0);
    const steps = reach.steps + pull.steps;
    return [
        {
            steps: (pace): number => shin.length / PACES[pace].pipe,
            at: (part): Stage => staged(shin.at(part), z),
        },
        {
            steps: (pace): number => steps * PACES[pace].move,
            at: (part): Stage => {
                const step = part * steps;
                const reached = Math.min(1, step / reach.steps);
                return staged(
                    reached < 1
                        ? reach.at(reached)
                        : pull.at((step - reach.steps) / pull.steps),
                    // As far as the edge once his hands are on it.
                    mix(z, to.z, reached),
                );
            },
        },
    ];
};

const alongEdge = ({ line }: Extract<WayLink, { kind: 'walk' }>): Leg => {
    let whole = 0;
    const parts = line.slice(1).map((to, index) => {
        const { x, y, z } = line[index] ?? to;
        const go = { x: to.x - x, y: to.y - y, z: to.z - z };
        const part = { go, start: whole, long: Math.hypot(go.x, go.y, go.z) };
        whole += part.long;
        return part;
    });
    // Towards us or away he hardly moves on the page: he goes as in the garden.
    const way = isDeep(line) ? 'garden' : 'roof';
    return {
        steps: (pace): number => Math.max(1, whole / PACES[pace][way]),
        at: (part): Stage => {
            const soles = { ...(line[0] ?? { x: 0, y: 0, z: 0 }) };
            for (const { go, start, long } of parts) {
                const share = clamp((part * whole - start) / (long || 1), 0, 1);
                soles.x += go.x * share;
                soles.y += go.y * share;
                soles.z += go.z * share;
            }
            return { soles, walks: true };
        },
    };
};

const hop = (
    from: Deep,
    { to, on }: Extract<WayLink, { kind: 'hop' }>,
): Leg => {
    const { steps, at } = hopTo(from, to);
    return {
        on,
        steps: (): number => steps,
        at: (part): Stage => {
            const { posture, gone } = at(part);
            return staged(posture, mix(from.z, to.z, gone));
        },
    };
};

const leap = (
    from: Deep,
    { line, to, on }: Extract<WayLink, { kind: 'leap' }>,
): Leg[] => {
    const edge = graspOf(line, to);
    const start = { x: from.x, y: from.y - SOLES };
    const flight = leapTo(start, edge, 0, GATHERS);
    const pull = pullUp(edge, to, 0);
    const onto = (stroke: Stroke, z: (part: number) => number): Leg => ({
        steps: (): number => stroke.steps,
        at: (part): Stage => staged(stroke.at(part), z(part)),
    });
    if (!flight) {
        return [still(from), still(to)];
    }
    // He is as far as the edge once his hands are on it.
    const { takes = 1 } = flight;
    const leaves = GATHERS / flight.steps;
    return [
        onto(flight, (part) =>
            mix(from.z, to.z, clamp((part - leaves) / (takes - leaves), 0, 1)),
        ),
        {
            ...onto(pull, () => to.z),
            on,
            steps: (pace): number => pull.steps * PACES[pace].move,
        },
    ];
};

const legsOf = (from: Deep, link: WayLink): Leg[] => {
    switch (link.kind) {
        case 'pipe':
            return upPipe(link);
        case 'walk':
            return [alongEdge(link)];
        case 'hop':
            return [hop(from, link)];
        case 'leap':
            return leap(from, link);
    }
};

const known = new WeakMap<Roof, readonly Leg[]>();

// The parts of the way onto a roof, from where he leaves the garden: asked at each frame, they are worked out once.
export const partsOf = (roof: Roof): readonly Leg[] => {
    const parts =
        known.get(roof) ??
        roof.links.flatMap((link, index) =>
            legsOf(roof.links[index - 1]?.to ?? roof.foot, link),
        );
    known.set(roof, parts);
    return parts;
};
