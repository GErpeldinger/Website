import { within, type Dice } from '../../projection/dice';
import type { Run, Stop } from '../../projection/scene';
import {
    add,
    clamp,
    lerp,
    mix,
    segments,
    subtract,
    type Point,
} from '../../projection/vector';
import { mixPoses, poses, upright, type Pose } from './poses';
import data from './squirrel.json';

// Its poses along a step, each at its part of it, from 0 to 1.
type Key = readonly [part: number, pose: Pose];
type Keys = readonly [Key, ...Key[]];

// A piece of its way: a bound, a leap, a look around. With one pose and nowhere to go, it is still.
interface Move {
    ms: number;
    from: Point;
    to: Point;
    // How high it jumps between the two, in metres.
    rise: number;
    keys: Keys;
    // Where its head is turned at both ends: 1 ahead, -1 behind it.
    turn: readonly [from: number, to: number];
}

interface Step extends Move {
    start: number;
    // The leg of the path it is on, from 0, and its two ends.
    leg: number;
    ends: readonly [Waypoint, Waypoint];
}

type Waypoint = Pick<Stop, 'climbs' | 'lost' | 'stay'> & { at: Point };

export interface Outing {
    path: readonly Waypoint[];
    steps: readonly Step[];
    ms: number;
    // When it first sits up, if it does.
    seen: number | undefined;
}

// What it looks like at one moment.
export interface Moment {
    at: Point;
    pose: Pose;
    turn: number;
    // The two ends of its leg: it faces the second.
    leg: readonly [Point, Point];
    // How much of it shows, from 1 down to 0 in the leaves.
    shown: number;
    // Nothing changes until then.
    still: boolean;
    until: number;
}

const { sit, nibble, chew, flick, crouch, stretch, land } = poses;

const BOUND: Keys = [
    [0, crouch],
    [0.3, stretch],
    [0.6, stretch],
    [0.85, land],
    [1, crouch],
];
const CLIMB: Keys = [
    [0, upright(crouch)],
    [0.5, upright(stretch)],
    [1, upright(crouch)],
];

interface Pace {
    stride: number;
    speed: number;
    rise?: number;
}

const strides = (
    from: Point,
    to: Point,
    { stride, speed, rise = 0 }: Pace,
    keys: Keys,
): Move[] => {
    const far = Math.hypot(...subtract(to, from));
    const count = Math.max(1, Math.round(far / stride));
    return Array.from({ length: count }, (_, i) => ({
        ms: (far / count / speed) * 1000,
        from: mix(from, to, i / count),
        to: mix(from, to, (i + 1) / count),
        rise,
        keys,
        turn: [1, 1],
    }));
};

// Up a trunk, onto something or down from it in one leap, or by small bounds on the grass.
const legOf = (
    from: Point,
    { at: to, climbs }: Waypoint,
    pace: Pace,
): Move[] => {
    const { leap, climb } = data;
    if (climbs) {
        return strides(from, to, climb, CLIMB);
    }
    return Math.abs(to[1] - from[1]) > leap.over
        ? [
              {
                  ms: leap.ms,
                  from,
                  to,
                  rise: leap.rise,
                  keys: BOUND,
                  turn: [1, 1],
              },
          ]
        : strides(from, to, pace, BOUND);
};

// What it does where it stops.
const stayOf = ({ at, stay, climbs }: Waypoint, roll: Dice): Move[] => {
    const move = (
        ms: number,
        from: Pose,
        to = from,
        turn: Move['turn'] = [1, 1],
    ): Move => ({
        ms,
        from: at,
        to: at,
        rise: 0,
        keys:
            from === to
                ? [[0, from]]
                : [
                      [0, from],
                      [1, to],
                  ],
        turn,
    });
    const rests = stay && ((): number => within(data.stays[stay], roll));
    if (!rests) {
        return [];
    }
    const twitch = [move(110, sit, flick), move(170, flick, sit)];
    switch (stay) {
        case 'pause':
            return [move(rests(), climbs ? upright(crouch) : crouch)];
        case 'look':
            return [
                move(170, crouch, sit),
                move(rests(), sit),
                ...twitch,
                move(150, sit, sit, [1, -1]),
                move(rests(), sit, sit, [-1, -1]),
                move(150, sit, sit, [-1, 1]),
                ...twitch,
                move(rests() / 2, sit),
                move(130, sit, crouch),
            ];
        case 'nibble': {
            const meal = (): Move[] =>
                Array.from(
                    { length: Math.round(within(data.bites, roll)) },
                    () => [move(75, nibble, chew), move(75, chew, nibble)],
                ).flat();
            return [
                move(170, crouch, nibble),
                ...meal(),
                move(rests(), nibble),
                ...meal(),
                move(120, nibble, sit),
                move(rests(), sit),
                ...twitch,
                move(130, sit, crouch),
            ];
        }
    }
};

interface Leg {
    moves: readonly Move[];
    stays: readonly Move[];
}

// What it does on each leg of the path, one after the other.
const outingOf = (
    path: readonly Waypoint[],
    legOn: (ends: readonly [Waypoint, Waypoint], leg: number) => Leg,
): Outing => {
    let ms = 0;
    let seen: number | undefined;
    const steps = segments(path).flatMap((ends, leg) => {
        const { moves, stays } = legOn(ends, leg);
        const all = [...moves, ...stays].map((move, i): Step => {
            const start = ms;
            ms += move.ms;
            // More than a pause: it sits up.
            if (i === moves.length && stays.length > 1) {
                seen ??= start;
            }
            return { ...move, start, leg, ends };
        });
        return all;
    });
    return { path, steps, ms, seen };
};

// A whole run, from one shelter to the other. The same dice give the same one.
export const outing = (run: Run, narrow: boolean, roll: Dice): Outing => {
    const path = run.path.map(({ narrow: aside = 0, at, ...rest }) => ({
        ...rest,
        at: add(at, [narrow ? aside : 0, 0, 0]),
    }));
    return outingOf(path, ([from, to]) => ({
        moves: legOf(from.at, to, data.bound),
        stays: stayOf(to, roll),
    }));
};

// Between the last key it has passed and the next: it goes all the way to each it has passed.
const poseAt = ([[, first], ...others]: Keys, part: number): Pose => {
    let pose = first;
    let since = 0;
    for (const [at, next] of others) {
        pose = mixPoses(pose, next, clamp((part - since) / (at - since), 0, 1));
        since = at;
    }
    return pose;
};

const stepAt = ({ steps }: Outing, time: number): Step | undefined =>
    steps.find(({ start, ms }) => time < start + ms);

const farFrom = (from: Point, to: Point): number =>
    Math.hypot(...subtract(to, from));

// Nothing once it is over.
export const momentAt = (way: Outing, time: number): Moment | undefined => {
    const step = stepAt(way, time);
    if (!step) {
        return undefined;
    }
    const { start, ms, from, to, rise, keys, turn, ends } = step;
    const part = (time - start) / ms;
    const [x, y, z] = mix(from, to, part);
    const at: Point = [x, y + 4 * rise * part * (1 - part), z];
    const [begin, end] = ends;
    return {
        at,
        pose: poseAt(keys, part),
        turn: lerp(turn[0], turn[1], part),
        leg: [begin.at, end.at],
        shown: end.lost
            ? Math.min(1, farFrom(at, end.at) / farFrom(begin.at, end.at))
            : 1,
        still: keys.length === 1 && turn[0] === turn[1],
        until: start + ms,
    };
};

const lengthOf = (path: readonly Waypoint[]): number =>
    segments(path).reduce(
        (sum, [from, to]) => sum + farFrom(from.at, to.at),
        0,
    );

// Scared at that moment, it runs for the nearest end of its way, along it, and stops nowhere.
export const bolt = (from: Outing, time: number): Outing => {
    const step = stepAt(from, time);
    const moment = momentAt(from, time);
    if (!step || !moment) {
        return from;
    }
    const { at, pose } = moment;
    const wayBy = (rest: readonly Waypoint[]): Waypoint[] => [
        { at },
        // It may stand right on the first.
        ...rest.filter((point, i) => i > 0 || farFrom(point.at, at) > 0),
    ];
    const ahead = wayBy(from.path.slice(step.leg + 1));
    const back = wayBy(from.path.slice(0, step.leg + 1).reverse());
    const path = lengthOf(back) < lengthOf(ahead) ? back : ahead;
    const startle: Move = {
        ms: data.bolt.startle,
        from: at,
        to: at,
        rise: 0,
        keys: [
            [0, pose],
            // Still upright where it holds on to a trunk.
            [1, path[1]?.climbs ? upright(crouch) : crouch],
        ],
        turn: [moment.turn, 1],
    };
    return outingOf(path, ([begin, end], leg) => ({
        moves: [
            ...(leg === 0 ? [startle] : []),
            ...legOf(begin.at, end, data.bolt),
        ],
        stays: [],
    }));
};
