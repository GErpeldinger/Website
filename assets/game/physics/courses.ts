import type { Point } from '../events/game_events';
import type { Pace, Pose } from '../ports/monkey';
import type { Eye, Roof, Roofs, Spot } from '../ports/scenery';
import { MONKEY_HEIGHT } from './bodies';
import { leapOut } from './leap_out';
import { mix } from './roof_legs';
import {
    doorOf,
    idOf,
    passOver,
    roofOf,
    RoofWay,
    seenFrom,
    sizeAt,
    spanOf,
    type Stage,
} from './roof_way';
import type { Out } from './steps';
import type { RoofSpot } from './ways';

const SOLES = MONKEY_HEIGHT / 2;

// His hands and his feet, the left ones first, from his middle, in his own px.
export interface Limbs {
    hands: readonly [Point, Point];
    feet: readonly [Point, Point];
}

// How he is at a point of a course: where his soles land on the page, and how big he is there.
export interface Shown extends Spot {
    // On his legs, or by his hands and his feet.
    walks?: boolean;
    pose?: Pose;
    limbs?: Limbs;
}

// A way through the picture, in parts: he is at 1.5 halfway along the second one.
export interface Course {
    readonly parts: number;
    // How many steps the part that starts at `leg` takes at this pace.
    stepsOf(leg: number, pace: Pace): number;
    at(part: number): Shown;
}

const shownAt = (
    { soles, walks, posture }: Stage,
    eye: Eye,
    pose: Pose,
): Shown => {
    const spot = {
        ...seenFrom(eye, soles),
        size: sizeAt(soles.z, eye),
        z: soles.z,
    };
    if (!posture) {
        return { ...spot, walks };
    }
    const middle = { x: soles.x, y: soles.y - SOLES };
    const from = ({ x, y }: Point): Point => ({
        x: x - middle.x,
        y: y - middle.y,
    });
    const { hands, feet } = posture;
    return {
        ...spot,
        walks,
        pose,
        limbs: {
            hands: [from(hands[0]), from(hands[1])],
            feet: [from(feet[0]), from(feet[1])],
        },
    };
};

// Onto a roof, from a point of the road.
export const ontoRoof = (
    roofs: Roofs,
    id: string,
    x: number,
): Course | undefined => {
    const { eye } = roofs;
    const roof = roofOf(roofs, id);
    if (!roof) {
        return undefined;
    }
    const way = new RoofWay(roof, eye, doorOf(roof, x));
    return {
        parts: way.top + 1,
        stepsOf: (leg, pace): number => way.stepsOf(leg, pace),
        at: (part): Shown => shownAt(way.at(part), eye, 'shin'),
    };
};

// How far he is on the way to another roof that passes by the place he is at.
export const onwardFrom = (
    roofs: Roofs,
    { roof: id, part }: RoofSpot,
    to: string,
): number | undefined => {
    const [from, other] = [roofOf(roofs, id), roofOf(roofs, to)];
    const wayOf = (roof: Roof): RoofWay =>
        new RoofWay(roof, roofs.eye, doorOf(roof, 0));
    return (
        from &&
        other &&
        passOver(
            { roof: from, way: wayOf(from) },
            { roof: other, way: wayOf(other) },
            part,
        )
    );
};

// Where he is once the picture has changed. His way may be there no more: on the roof already, he stays at the same
// place, as if he had come by another. Undefined when nothing bears him.
export const stillAt = (
    before: Roofs,
    spot: RoofSpot,
    now: Roofs,
): RoofSpot | undefined => {
    if (roofOf(now, spot.roof)) {
        return spot;
    }
    const was = roofOf(before, spot.roof);
    const other = now.all.find(({ onto }) => onto === was?.onto);
    if (!was || !other) {
        return undefined;
    }
    const [from, to] = [
        new RoofWay(was, before.eye, 0),
        new RoofWay(other, now.eye, 0),
    ];
    if (spot.part < from.top) {
        return undefined;
    }
    const [old, span] = [spanOf(was), spanOf(other)];
    const along = (from.xAt(spot.part) - old.from) / (old.to - old.from);
    return {
        roof: idOf(other),
        part: to.partAt(mix(span.from, span.to, along)),
    };
};

// From there onto the page: undefined when he is not on it yet, or when it is out of his reach.
export const outOf = (
    roofs: Roofs,
    { roof: id, part }: RoofSpot,
    { to, soles }: Out,
): Course | undefined => {
    const { eye } = roofs;
    const roof = roofOf(roofs, id);
    const way = roof && new RoofWay(roof, eye, doorOf(roof, 0));
    if (!way || part < way.top) {
        return undefined;
    }
    const leap = leapOut(way.at(part).soles, to, soles);
    return (
        leap && {
            parts: 1,
            stepsOf: (): number => leap.steps,
            at: (gone): Shown => shownAt(leap.at(gone), eye, 'climb'),
        }
    );
};
