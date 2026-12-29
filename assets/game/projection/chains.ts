import type { SceneObject } from './scene';
import { apart, between, type Deep } from './sight';
import { segments } from './vector';

// One move of a way up, from where the one before ends: up a pipe and onto an edge, along what he stands on, a hop
// from his feet to his feet, or a leap to an edge that his hands take. `line` is that edge. Another way to go
// is one more of them.
type Link =
    | { kind: 'pipe'; pipe: Deep[]; line: Deep[]; to: Deep }
    | { kind: 'walk'; line: Deep[]; to: Deep }
    | { kind: 'hop'; to: Deep; on: string }
    | { kind: 'leap'; line: Deep[]; to: Deep; on: string };

// A line he can stand on: a part of a house or not, and as wide as deep or not.
export interface Edge {
    object: SceneObject;
    name: string;
    line: Deep[];
    isHouse: boolean;
    isAcross: boolean;
}

export interface Pipe {
    object: SceneObject;
    name: string;
    points: Deep[];
}

// From the floor to a roof, a move after the other.
export interface Chain {
    line: Deep[];
    onto: string;
    by: string;
    foot: Deep;
    links: Link[];
    // Where he passes, and what can't hide him there: he is on it.
    seen: { object: SceneObject[]; points: Deep[] }[];
    long: number;
}

interface Reach {
    hop: number;
    leap: { up: number; across: number; reach: number };
    wide: number;
}

interface Ground {
    // A metre, and the floor, in pixels of the road.
    metre: number;
    floor: number;
    // How far behind the road an object starts.
    nearest: (object: SceneObject) => number;
}

// In metres: a pipe goes with an edge whose end is this near its top, and he walks from an edge to another this near.
const NEAR = 0.6;
const TOUCH = 0.4;
// He hops this far and this high, and leaps this far towards us or away.
const HOPS = 2;
const HIGH = 1;
const DEEP = 1.6;
// The edge of a roof this near is a step up.
const STRIDE = 1;
// Lower than this, in pixels, one edge is as high as another.
const LEVEL = 1;
// From the end of an edge to the nearest he stands on it, in pixels: on a roof, and on what is narrow.
const INSET = 24;
const NARROW = 20;

const lengthOf = (points: readonly Deep[]): number =>
    segments(points).reduce((sum, [from, to]) => sum + apart(from, to), 0);

// The nearest place to a point where he can stand on an edge.
const nearestOn = ({ line, isAcross, isHouse }: Edge, to: Deep): Deep => {
    const inset = isAcross ? (isHouse ? INSET : NARROW) : 0;
    const [low, high] = [
        (line[0]?.x ?? 0) + inset,
        (line.at(-1)?.x ?? 0) - inset,
    ];
    const places = segments(line).map(([from, end]) => {
        const [x, y, z] = [end.x - from.x, end.y - from.y, end.z - from.z];
        const part =
            ((to.x - from.x) * x + (to.y - from.y) * y + (to.z - from.z) * z) /
            (x * x + y * y + z * z);
        const [first, last] = isAcross
            ? [(low - from.x) / x, (high - from.x) / x]
            : [0, 1];
        const at = Math.min(
            Math.min(1, last),
            Math.max(Math.max(0, first), part),
        );
        return between(from, end, at);
    });
    const [nearest = to] = places.sort((a, b) => apart(a, to) - apart(b, to));
    return nearest;
};

const NOWHERE: Deep = { x: Infinity, y: Infinity, z: Infinity };

// Its left end, then its right one.
const endsOf = ({ line }: Pick<Edge, 'line'>): [Deep, Deep] => [
    line[0] ?? NOWHERE,
    line.at(-1) ?? NOWHERE,
];

// Where he steps from the end of an edge to another's.
const touching = (from: Edge, to: Edge, metre: number): Deep | undefined =>
    endsOf(from).find((end) =>
        endsOf(to).some((other) => apart(end, other) <= TOUCH * metre),
    );

const isHop = (from: Deep, to: Deep, { hop }: Reach, metre: number): boolean =>
    from.y - to.y > LEVEL &&
    from.y - to.y <= Math.min(hop, HIGH * metre) &&
    Math.hypot(from.x - to.x, from.z - to.z) <= HOPS * metre;

const isLeap = (
    from: Deep,
    to: Deep,
    { leap: { up, across, reach } }: Reach,
    metre: number,
): boolean => {
    const rise = from.y - to.y - reach;
    return (
        rise > -reach &&
        rise <= up &&
        Math.abs(to.x - from.x) <= across &&
        Math.abs(to.z - from.z) <= DEEP * metre
    );
};

interface Part {
    edge: Edge;
    // What he has gone by so far.
    by: string;
    at: Deep;
    links: Link[];
    seen: Chain['seen'];
}

const middleOf = (edge: Edge): Deep => between(...endsOf(edge), 0.5);

// What he can go on to from there, if he can.
const onwards = (
    { edge, by, at, links, seen }: Part,
    to: Edge,
    climber: Reach,
    metre: number,
): Part | undefined => {
    const corner = touching(edge, to, metre);
    const object = [edge.object, to.object];
    if (corner) {
        const lands = nearestOn(to, corner);
        const line = [
            at,
            ...edge.line
                .filter(
                    ({ x }) => (x - at.x) * (x - corner.x) < 0 && edge.isAcross,
                )
                .sort((a, b) => Math.abs(a.x - at.x) - Math.abs(b.x - at.x)),
            corner,
            lands,
        ];
        return {
            edge: to,
            by,
            at: lands,
            links: [...links, { kind: 'walk', line, to: lands }],
            seen: [...seen, { object, points: line }],
        };
    }
    if (edge.isHouse) {
        return undefined;
    }
    // He goes along what he is on, to the nearest of the next: of a roof, that is an end, as he goes on to the other.
    const middle = middleOf(edge);
    const [left, right] = endsOf(to);
    const end = apart(middle, left) < apart(middle, right) ? left : right;
    const next = nearestOn(to, to.isHouse ? end : middle);
    const from = nearestOn(edge, next);
    const lands = nearestOn(to, from);
    const on = to.object.name;
    const isStep = !to.isHouse || apart(from, lands) <= STRIDE * metre;
    const link: Link | undefined =
        isStep && isHop(from, lands, climber, metre)
            ? { kind: 'hop', to: lands, on }
            : to.isAcross && isLeap(from, lands, climber, metre)
              ? { kind: 'leap', line: to.line, to: lands, on }
              : undefined;
    const steps: Link[] =
        apart(at, from) > 1
            ? [{ kind: 'walk', line: [at, from], to: from }]
            : [];
    return (
        link && {
            edge: to,
            by: to.isHouse || to.object === edge.object ? by : `${by} ${on}`,
            at: lands,
            links: [...links, ...steps, link],
            seen: [...seen, { object, points: [at, from, lands] }],
        }
    );
};

// From one start, every edge he gets to by the fewest moves, for each set of things he goes by.
const spread = (
    starts: readonly Part[],
    edges: readonly Edge[],
    climber: Reach,
    metre: number,
): Part[] => {
    const known = [...starts];
    for (const part of known) {
        const next = edges
            .flatMap((to) => onwards(part, to, climber, metre) ?? [])
            .filter(({ edge, by }) =>
                known.every((each) => each.edge !== edge || each.by !== by),
            );
        // He hops as high as he can before he leaps.
        const hops = next.filter(({ links }) => links.at(-1)?.kind === 'hop');
        known.push(...(hops.length > 0 ? hops : next));
    }
    return known;
};

// Every way from the floor onto a roof: a chain of moves from an edge of the scene to the next, whatever they are.
export const chainsTo = (
    edges: readonly Edge[],
    pipes: readonly Pipe[],
    climber: Reach,
    { metre, floor, nearest }: Ground,
): Chain[] => {
    const chains = (foot: Deep, starts: readonly Part[]): Chain[] =>
        spread(starts, edges, climber, metre)
            .filter(({ edge: { isHouse, isAcross } }) => isHouse && isAcross)
            .map(({ edge, by, links, seen }) => ({
                line: edge.line,
                onto: edge.name,
                by,
                foot,
                links,
                seen,
                long: Math.round(
                    foot.z +
                        seen.reduce(
                            (sum, { points }) => sum + lengthOf(points),
                            0,
                        ),
                ),
            }));
    return [
        ...pipes.flatMap(({ object, name, points }) => {
            const [foot, top] = [points[0], points.at(-1)] as [Deep, Deep];
            const starts = edges
                .filter(
                    (edge) =>
                        edge.object === object &&
                        endsOf(edge).some(
                            (end) => apart(end, top) <= NEAR * metre,
                        ),
                )
                .map((edge): Part => {
                    const at = nearestOn(edge, top);
                    const { line } = edge;
                    return {
                        edge,
                        by: name,
                        at,
                        links: [{ kind: 'pipe', pipe: points, line, to: at }],
                        seen: [{ object: [object], points }],
                    };
                });
            return chains(foot, starts);
        }),
        ...edges
            .filter(({ isHouse }) => !isHouse)
            .flatMap((edge) => {
                const { object } = edge;
                const at = nearestOn(edge, middleOf(edge));
                const z = nearest(object) - climber.wide / 2;
                const foot = { x: at.x, y: floor, z };
                if (z <= 0 || !isHop(foot, at, climber, metre)) {
                    return [];
                }
                const start: Part = {
                    edge,
                    by: object.name,
                    at,
                    links: [{ kind: 'hop', to: at, on: object.name }],
                    seen: [{ object: [object], points: [foot, at] }],
                };
                return chains(foot, [start]);
            }),
    ];
};
