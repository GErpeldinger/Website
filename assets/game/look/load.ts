import type { Point } from '../events/game_events';
import type { Pose } from '../ports/monkey';

// What is in his hands or on its way there, from his middle and turned as he is, in his own px.
export interface Load extends Point {
    // As it is drawn, upright, and how it is turned.
    readonly width: number;
    readonly height: number;
    readonly angle: number;
    // He goes for it, has it, moves it about, or has just let it go.
    readonly how: 'takes' | 'holds' | 'moves' | 'sends';
    // How long ago he let it go, from 0 to 1 when his hands are done with it.
    readonly gone?: number;
}

// Where a palm goes. It `holds` still, `moves` with what it is on, or `opens`, on nothing.
export interface Palm extends Point {
    readonly hand?: 'holds' | 'moves' | 'opens';
}

type Way = -1 | 1;
// The left hand first. Undefined leaves it to the pose.
export type Palms = readonly [Palm | undefined, Palm | undefined];

// Seated on an edge, he comes down by this much for his thighs to be where his soles were, and behind the cards
// he plays, for his hips to be.
export const SEATED: Partial<Record<Pose, number>> = { perch: 11, play: 14 };

// From his middle.
const SHOULDER: Point = { x: 12.8, y: 7.4 };
const AT_EASE: Point = { x: 19.6, y: 26 };
// On its way down from over his head, wide of his face.
const DOWN: Point = { x: 34, y: 0 };
// An arm goes this far from its shoulder, and this much further straight up, over his head.
const ARM = 38;
const UP = 22;
// He begins to hold a hand out to what is this far from its shoulder.
const FAR = 60;
// He has a palm on each side of a piece no wider than this, and both under one that is.
const WIDEST = 46;
const UNDER = 18;
// A palm is this far off a side, for its fingers to be on it, and this much of the height under the middle.
const OFF = 0.5;
const LOW = 0.1;
// Half as wide as his face, and where it starts and ends.
const FACE = { wide: 22, top: -42, low: 10, ease: 10 };
// What passes close to his face has a hand this close to it all the same, but never over his glasses.
const CLOSE = 2;
const GLASSES = { wide: 18, top: -28, low: -2, ease: 6 };
// Over his head from this high, and this far to a side.
const HIGH = 36;
const ASIDE = 28;

const clamp = (x: number, most: number): number =>
    Math.max(-most, Math.min(most, x));

const plus = (one: Point, other: Point): Point => ({
    x: one.x + other.x,
    y: one.y + other.y,
});

const times = ({ x, y }: Point, by: number): Point => ({
    x: x * by,
    y: y * by,
});

const between = (from: Point, to: Point, part: number): Point =>
    plus(times(from, 1 - part), times(to, part));

// Round the origin.
export const turned = ({ x, y }: Point, angle: number): Point => {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return { x: x * cos - y * sin, y: x * sin + y * cos };
};

const at = (load: Load, spot: Point): Point =>
    plus(load, turned(spot, load.angle));

// Where he holds it over his head: whatever way up it is, the hand of a side is on that side.
const gripOf = (load: Load, way: Way): Point => {
    const { width, height, angle } = load;
    const spot =
        width > WIDEST
            ? { x: way * UNDER, y: height / 2 }
            : { x: way * (width / 2 + OFF), y: height * LOW };
    return at(load, times(spot, Math.sign(Math.cos(angle))));
};

const shoulderOf = (way: Way): Point => ({
    x: way * SHOULDER.x,
    y: SHOULDER.y,
});

// The point of it that is nearest to that shoulder.
const nearOf = (load: Load, way: Way): Point => {
    const from = shoulderOf(way);
    const { x, y } = turned(
        { x: from.x - load.x, y: from.y - load.y },
        -load.angle,
    );
    return at(load, {
        x: clamp(x, load.width / 2),
        y: clamp(y, load.height / 2),
    });
};

// How much it is over his head: 0 beside him or low, 1 where he carries it, even when he leans as he runs.
const overhead = ({ x, y, width }: Load): number => {
    const part = Math.min(
        1.6 * (1 - Math.abs(x) / (width / 2 + ASIDE)),
        -y / HIGH,
        1,
    );
    const over = Math.max(0, part);
    return over * over * (3 - 2 * over);
};

// How far from his middle a palm that high is clear of it.
const clearOf = ({ wide, top, low, ease }: typeof FACE, y: number): number =>
    wide * Math.max(0, Math.min((y - top) / ease, (low - y) / ease, 1));

// Beside his face and not across it, but no further than that from where it should be.
const beside = ({ x, y }: Point, way: Way, most: number): Point => {
    const out = way * x;
    const near = Math.max(out + most, clearOf(GLASSES, y));
    return { x: way * Math.max(out, Math.min(clearOf(FACE, y), near)), y };
};

// As far as his arm goes, and then open on nothing.
const reach = (
    spot: Point,
    way: Way,
    hand: Palm['hand'],
    aside = Infinity,
): Palm => {
    const to = beside(spot, way, aside);
    const from = shoulderOf(way);
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    const most = ARM + UP * Math.max(0, (from.y - to.y) / far);
    return far > most
        ? { ...between(from, to, most / far), hand: 'opens' }
        : { ...to, hand };
};

// The hand on its side is on it all along, and the other one joins over his head.
const handOn = (load: Load, way: Way, near: Way): Palm =>
    reach(
        between(
            way === near
                ? nearOf(load, way)
                : { x: way * AT_EASE.x, y: AT_EASE.y },
            gripOf(load, way),
            overhead(load),
        ),
        way,
        load.how === 'holds' ? 'holds' : 'moves',
        way === near ? CLOSE : Infinity,
    );

// A hand held out to what he comes near, open until he has it. Out of his reach, it is the pose's.
const towards = (load: Load, way: Way): Palm | undefined => {
    const to = nearOf(load, way);
    const from = shoulderOf(way);
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    const part = Math.min(1, (FAR - far) / (FAR - ARM));
    if (part <= 0) {
        return undefined;
    }
    const { x, y } = reach(to, way, 'opens');
    return {
        ...between({ x: way * AT_EASE.x, y: AT_EASE.y }, { x, y }, part),
        hand: 'opens',
    };
};

// His hand on the piece he is busy with. Undefined once it is gone from its side, or to the pose.
const busyWith = (load: Load, way: Way, near: Way): Palm | undefined => {
    switch (load.how) {
        case 'takes':
            return way === near ? towards(load, way) : undefined;
        case 'sends': {
            // Neither arm goes across his face, nor down after what flies home under him.
            const to = gripOf(load, way);
            const down = Math.max(0, 2 * (load.gone ?? 0) - 1);
            return Math.sign(to.x) === way && to.y < 0
                ? {
                      ...between(
                          reach(to, way, 'opens'),
                          { x: way * DOWN.x, y: DOWN.y },
                          down,
                      ),
                      hand: 'opens',
                  }
                : undefined;
        }
        default:
            return handOn(load, way, near);
    }
};

// Over a stack this much higher than his head, in his own px, it goes from the stack and not from his hand.
const TOP = -62;

const sideOf = ({ x }: Load): Way => (x < 0 ? -1 : 1);

// Where his palms go for what he has in hand, and for the piece under it when that is one of a stack.
export const palmsOn = ([load, under]: readonly Load[]): Palms => {
    if (!load) {
        return [undefined, undefined];
    }
    // The first one goes over his head before he does anything else.
    if (under && overhead(under) < 0.5) {
        return palmsOn([under]);
    }
    const near = sideOf(load);
    const palm = (way: Way): Palm | undefined =>
        under && (way !== near || load.y < TOP)
            ? handOn(under, way, way)
            : busyWith(load, way, near);
    return [palm(-1), palm(1)];
};
