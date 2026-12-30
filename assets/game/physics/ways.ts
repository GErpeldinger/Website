import type { Point } from '../events/game_events';
import { ARM, isAtArm } from '../ports/monkey_cigarette';
import type { Pace } from '../ports/monkey';
import {
    MONKEY_HEIGHT,
    MONKEY_WIDTH,
    type Bounds,
    type Backdrop,
} from './bodies';
import { edgesOf, TALL, type Edge, type Feet, type Span } from './edges';
import { clamp } from './holds';
import { goAlong, linksFrom } from './links';
import { gripOn, type Grip, type Ledge, type Rail } from './rails';
import { farPerches, NEAR, OFF, restOnRoof } from './roof_places';
import { secondsOf, THERE, type Link, type Spot, type Step } from './steps';
import { ARMS, durationOf } from './strokes';
import { costOf } from './whims';

export type { Grip, Ledge } from './rails';

// Where he starts from: his middle in the air, his soles, what his hands are on, or a part of the way onto a
// roof of the picture.
export type Start =
    | RoofSpot
    | { middle: Point }
    | { soles: Point }
    | { id: number; hands: Point };

export interface RoofSpot {
    // As `idOf` names it.
    readonly roof: string;
    readonly part: number;
}

// A place where he can stay.
export interface Perch extends Point {
    // How far along it he can stay.
    readonly from: number;
    readonly to: number;
    // On a roof of the picture, behind the page, and what each way up there starts by.
    readonly far?: boolean;
    readonly by?: readonly string[];
}

// The nearest place where he can stay, the one at a point, by a way onto a roof if it is said, a point within
// his arm's reach whatever he holds or stands on, a point under his soles whatever he covers there, or the road.
export type Goal =
    | 'rest'
    | 'down'
    | { rest: Point; by?: string | undefined }
    | { reach: Point }
    | { stand: Point };

export interface Way {
    readonly steps: readonly Step[];
    // How long it takes, with what its efforts cost him.
    readonly seconds: number;
}

export interface Asking {
    // He may jump higher than twice himself.
    tall?: boolean;
    // From one time to the next he doesn't take the same way: each link costs him a little more or less.
    mood?: number;
    // The way he last took onto a roof: he takes another unless it is much longer.
    last?: string | undefined;
    // He runs through the picture. He walks when not said.
    hurries?: boolean | undefined;
}

// Let go of in the air, his hands and his feet go to what is this near his body: how far he reaches, and a
// small jump.
const CATCH = 65;
// He stands on what is this near under his soles.
const UNDER = 6;
// He takes what he reaches for from this near across, though his arm goes further.
const BESIDE = 40;
interface Reached extends Way {
    readonly spot: Spot;
}

// How far a point is from his body.
const farFrom = (middle: Point, { x, y }: Point): number =>
    Math.hypot(
        Math.max(0, Math.abs(x - middle.x) - MONKEY_WIDTH / 2),
        Math.max(0, Math.abs(y - middle.y) - MONKEY_HEIGHT / 2),
    );

// Where he can stay on an edge, the nearest to a point of it.
const restNear = (rests: readonly Span[], x: number): number | undefined =>
    rests
        .map(({ from, to }) => clamp(x, from, to))
        .sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0];

// How high the top of his head is there.
const headAt = ({ edge, by }: Spot, x: number): number =>
    by === 'hands'
        ? (edge.hands?.at(x) ?? Infinity) + ARMS - MONKEY_HEIGHT / 2
        : (edge.feet?.at(x) ?? Infinity) - MONKEY_HEIGHT;

const along = ({ edge, by }: Spot): Span | undefined => edge[by];

// Where along the edge he is on he has what he wants, and what it costs him to have it there rather than
// elsewhere. Undefined if he hasn't.
type Aim = (spot: Spot) => { x: number; off: number } | undefined;

const reaching =
    (point: Point): Aim =>
    (spot) => {
        const span = along(spot);
        // What lies on the page is far in front of the picture.
        if (!span || spot.edge.roof) {
            return undefined;
        }
        const near = clamp(point.x, span.from, span.to);
        const x = clamp(spot.x, near - BESIDE, near + BESIDE);
        // Between two letters there is nothing to hold: his hands stay on the nearest one.
        const hands = spot.by === 'hands' ? spot.edge.hands : undefined;
        const at = [clamp(x, span.from, span.to), near]
            .map((each) => hands?.grip(each).at.x ?? each)
            .find(
                (each) =>
                    Math.abs(point.x - each) <= ARM - THERE &&
                    isAtArm(point, { x: each, y: headAt(spot, each) }),
            );
        return at === undefined ? undefined : { x: at, off: 0 };
    };

const standing =
    (at: Point): Aim =>
    ({ edge: { feet, roof }, by }) => {
        if (!feet || roof || by !== 'feet') {
            return undefined;
        }
        const x = clamp(at.x, feet.from, feet.to);
        return Math.abs(x - at.x) <= THERE &&
            Math.abs(feet.at(x) - at.y) <= THERE
            ? { x, off: 0 }
            : undefined;
    };

const resting =
    (lowest: number, at?: Point, way?: string): Aim =>
    ({ edge: { feet, roof }, by, x }) => {
        if (feet && roof) {
            return at && (way ?? roof.roof.by) === roof.roof.by
                ? restOnRoof(feet, roof, at)
                : undefined;
        }
        const to =
            feet && by === 'feet'
                ? restNear(feet.rests, at?.x ?? x)
                : undefined;
        if (!feet || to === undefined) {
            return undefined;
        }
        const y = feet.at(to);
        if (!at) {
            return y <= lowest ? { x: to, off: 0 } : undefined;
        }
        const [across, up] = [Math.abs(to - at.x), Math.abs(y - at.y)];
        return Math.max(across, up) <= NEAR
            ? { x: to, off: (across + up) * OFF }
            : undefined;
    };

const paceOf = (hurries = false): Pace => (hurries ? 'run' : 'walk');

const isDownward = ({ steps }: Link): boolean =>
    steps.every(({ type }) => type !== 'leap' && type !== 'spring');

// The ways he can take in a place as it is now: the lines of the page as its pieces hang, the roofs
// of the picture, and the road. `version` counts the changes: a way worked out on another may be broken.
export class Ways {
    readonly version: number;
    readonly #edges: readonly Edge[];
    readonly #road: Edge & { feet: Feet };
    readonly #rails: readonly Rail[];
    #perches: Perch[] | undefined;

    constructor(
        ledges: readonly Ledge[],
        solid: readonly Pick<Ledge, 'body'>[],
        bounds: Bounds,
        backdrop: Backdrop = {},
        version = 0,
    ) {
        const { edges, road, rails } = edgesOf(ledges, solid, bounds, backdrop);
        this.#edges = edges;
        this.#road = road;
        this.#rails = rails;
        this.version = version;
    }

    // The middle of each place he can climb to from the road, and stay.
    get perches(): readonly Perch[] {
        if (!this.#perches) {
            const { from, to } = this.#road.feet;
            const start: Spot = {
                edge: this.#road,
                by: 'feet',
                x: (from + to) / 2,
            };
            this.#perches = [
                ...this.#spread([{ spot: start, steps: [] }], { tall: true }),
            ].flatMap(({ spot: { edge, by } }) =>
                by === 'feet' && edge.feet && !edge.roof
                    ? edge.feet.rests.map((rest) => {
                          const x = (rest.from + rest.to) / 2;
                          const { at } = edge.feet ?? this.#road.feet;
                          return { x, y: at(x), ...rest };
                      })
                    : [],
            );
            this.#perches.push(...this.#edges.flatMap(farPerches));
        }
        return this.#perches;
    }

    // How his hands are at a point of what he holds.
    gripAt(id: number, at: Point): Grip {
        return gripOn(this.#rails, id, at);
    }

    // The nearest to `x` he can walk to without leaving what he stands on.
    alongFooting(soles: Point, x: number): number {
        const { from, to } = this.#footing(soles)?.feet ?? {
            from: soles.x,
            to: soles.x,
        };
        return clamp(x, from, to);
    }

    // On a piece that hangs, where his ways start from: not on the road, nor on a loose piece.
    isUpOn(soles: Point): boolean {
        const edge = this.#footing(soles);
        return edge !== undefined && edge !== this.#road;
    }

    // What he does to get there, in order: nothing when he is there already, undefined when there is no way.
    find(start: Start, goal: Goal, asking: Asking = {}): Way | undefined {
        // Nothing up there takes him down.
        const down =
            goal === 'down'
                ? this.#best(start, goal, asking, isDownward)
                : undefined;
        return (
            down ??
            this.#best(start, goal, asking) ??
            // Nowhere to stay as high as he hangs: he goes to a lower place rather than fall.
            // Stryker disable next-line all: any other time it would be the same search again, for nothing
            (goal === 'rest' && 'hands' in start
                ? this.#best(start, goal, asking, () => true, Infinity)
                : undefined)
        );
    }

    #best(
        start: Start,
        goal: Goal,
        asking: Asking,
        may: (link: Link) => boolean = () => true,
        // No lower than his feet as he hangs.
        lowest = 'hands' in start ? start.hands.y + TALL : Infinity,
    ): Way | undefined {
        const aim = this.#aim(goal, lowest);
        let best: (Way & { cost: number }) | undefined;
        for (const { spot, steps, seconds } of this.#spread(
            this.#from(start, asking.hurries),
            asking,
            may,
        )) {
            // Stryker disable next-line all: the others take longer, it only saves the time to look at them
            if (best && seconds >= best.cost) {
                break;
            }
            const there = aim(spot);
            if (!there) {
                continue;
            }
            const last = goAlong(spot, there.x, paceOf(asking.hurries));
            const takes = seconds + secondsOf(last);
            if (!best || takes + there.off < best.cost) {
                best = {
                    steps: [...steps, ...last],
                    seconds: takes,
                    cost: takes + there.off,
                };
            }
        }
        return best && { steps: best.steps, seconds: best.seconds };
    }

    // In the air there, he has something to take. Put down on the floor, he stays on it.
    isNear(middle: Point): boolean {
        return (
            middle.y + MONKEY_HEIGHT / 2 <
                this.#road.feet.at(middle.x) - UNDER &&
            this.#caught(middle).length > 0
        );
    }

    // Every spot he can get to from there, the nearest first: each edge once by his hands, and once on his feet.
    *#spread(
        from: readonly Link[],
        asking: Asking,
        may: (link: Link) => boolean = () => true,
    ): Generator<Reached> {
        const known = new Map<string, Reached>();
        const left = new Set<string>();
        const all = [...this.#edges, this.#road];
        const add = (link: Link, before?: Reached): void => {
            const { edge } = link.spot;
            const at = all.indexOf(edge);
            const cost = costOf(before && all.indexOf(before.spot.edge), at, {
                asking,
                roof: before?.spot.edge.roof ? undefined : edge.roof,
            });
            if (cost === undefined) {
                return;
            }
            const key = `${String(at)} ${link.spot.by}`;
            const seconds =
                (before?.seconds ?? 0) + secondsOf(link.steps) * cost;
            const best = known.get(key);
            if (!best || seconds < best.seconds) {
                known.set(key, {
                    spot: link.spot,
                    steps: [...(before?.steps ?? []), ...link.steps],
                    seconds,
                });
                left.add(key);
            }
        };
        for (const link of from) {
            add(link);
        }
        while (left.size > 0) {
            const key = [...left].reduce((a, b) =>
                (known.get(b)?.seconds ?? 0) < (known.get(a)?.seconds ?? 0)
                    ? b
                    : a,
            );
            left.delete(key);
            const next = known.get(key);
            if (!next) {
                return;
            }
            yield next;
            for (const link of linksFrom(
                next.spot,
                { edges: this.#edges, road: this.#road },
                { tall: asking.tall === true, pace: paceOf(asking.hurries) },
            )) {
                if (may(link)) {
                    add(link, next);
                }
            }
        }
    }

    #aim(goal: Goal, lowest: number): Aim {
        if (goal === 'down') {
            return ({ edge, x }): ReturnType<Aim> =>
                edge === this.#road ? { x, off: 0 } : undefined;
        }
        if (goal !== 'rest' && 'reach' in goal) {
            return reaching(goal.reach);
        }
        if (goal !== 'rest' && 'stand' in goal) {
            return standing(goal.stand);
        }
        return goal === 'rest'
            ? resting(lowest)
            : resting(lowest, goal.rest, goal.by);
    }

    #from(start: Start, hurries?: boolean): Link[] {
        if ('roof' in start) {
            return this.#onRoof(start, hurries);
        }
        return 'middle' in start
            ? this.#caught(start.middle)
            : [{ spot: this.#spot(start), steps: [] }];
    }

    // The nearest point of each edge, by his hands or on his feet.
    #caught(middle: Point): Link[] {
        const road = this.#road.feet;
        const inFront = this.#edges.filter((edge) => !edge.roof);
        return inFront.flatMap((edge): Link[] => {
            const { hands, feet } = edge;
            const links: Link[] = [];
            const near = hands && clamp(middle.x, hands.from, hands.to);
            const seconds = (far: number): number =>
                0.2 + durationOf('reach', far);
            if (hands && near !== undefined) {
                const to = hands.grip(near);
                const far = farFrom(middle, to.at);
                // His legs have room under it.
                if (far <= CATCH && to.at.y + TALL <= road.at(near)) {
                    links.push({
                        spot: { edge, by: 'hands', x: near },
                        steps: [{ type: 'leap', to, seconds: seconds(far) }],
                    });
                }
            }
            const x = feet && clamp(middle.x, feet.from, feet.to);
            if (feet && x !== undefined) {
                const soles = { x, y: feet.at(x) };
                const far = farFrom(middle, soles);
                const isLow = soles.y + TALL > road.at(x);
                if (far <= CATCH && (isLow || soles.y >= middle.y)) {
                    links.push({
                        spot: { edge, by: 'feet', x },
                        steps: [
                            {
                                type: 'drop',
                                soles,
                                seconds: seconds(far) - 0.1,
                            },
                        ],
                    });
                }
            }
            return links;
        });
    }

    // Not on it yet, he goes on there first.
    #onRoof({ roof: id, part }: RoofSpot, hurries?: boolean): Link[] {
        const edge = this.#edges.find(({ roof }) => roof?.id === id);
        if (!edge?.roof) {
            return [];
        }
        const { way } = edge.roof;
        return [
            {
                spot: { edge, by: 'feet', x: way.xAt(part) },
                steps:
                    part < way.top
                        ? [
                              {
                                  type: 'roof',
                                  id,
                                  part: way.top,
                                  seconds: way.secondsOf(
                                      part,
                                      way.top,
                                      paceOf(hurries),
                                  ),
                              },
                          ]
                        : [],
            },
        ];
    }

    #spot(start: Exclude<Start, { middle: Point } | RoofSpot>): Spot {
        if ('hands' in start) {
            return this.#held(start.id, start.hands);
        }
        const { x, y } = start.soles;
        return {
            edge: this.#footing(start.soles) ?? {
                feet: { at: (): number => y, from: x, to: x, rests: [] },
            },
            by: 'feet',
            x,
        };
    }

    // What he stands on. By the end of a piece, half of him is past it: he can still go from there.
    #footing({ x, y }: Point): Edge | undefined {
        const off = ({ feet, roof }: Edge): number =>
            feet !== undefined &&
            !roof &&
            Math.abs(feet.at(clamp(x, feet.from, feet.to)) - y) <= UNDER
                ? Math.abs(clamp(x, feet.from, feet.to) - x)
                : Infinity;
        return [...this.#edges, this.#road]
            .filter((each) => off(each) <= MONKEY_WIDTH)
            .sort((a, b) => off(a) - off(b))[0];
    }

    // The edge his hands are on, or only what they hold when it is none of them.
    #held(id: number, at: Point): Spot {
        const grip = this.gripAt(id, at);
        const edge = this.#edges.find(({ hands }) => {
            const x = hands && clamp(at.x, hands.from, hands.to);
            return (
                hands &&
                x !== undefined &&
                hands.grip(x).id === id &&
                Math.abs(x - at.x) <= THERE
            );
        });
        return {
            edge: edge ?? {
                hands: {
                    from: at.x,
                    to: at.x,
                    at: (): number => at.y,
                    grip: (): Grip => grip,
                },
            },
            by: 'hands',
            x: at.x,
        };
    }
}
