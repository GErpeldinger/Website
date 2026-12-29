import type { Point } from '../events/game_events';
import type { Deep, Eye, Roof, Roofs } from '../ports/scenery';
import type { Pace } from '../ports/monkey';
import { clamp } from './holds';
import {
    between,
    mix,
    PACES,
    partsOf,
    pointAt,
    type Leg,
    type Stage,
} from './roof_legs';

export { pointAt } from './roof_legs';
export type { Stage } from './roof_legs';

// He never looks smaller, or bigger, by more than this from a step to the next.
const SHRINKS = 0.034;
// From the end of the roof to the nearest he stands on it.
const INSET = 24;
// Two ways meet where they are this near, in px, and he looks for it in this many places.
const SAME = 7;
const SEARCHES = 400;

export const sizeAt = (z: number, { focal }: Eye): number =>
    focal / (focal + z);

// Where what is there lands on the page.
export const seenFrom = (eye: Eye, { x, y, z }: Deep): Point => {
    const size = sizeAt(z, eye);
    return {
        x: eye.center + (x - eye.center) * size,
        y: eye.horizon + (y - eye.horizon) * size,
    };
};

// A roof and one way onto it, the same at every size of the page: which ways there are changes with it.
export const idOf = ({ onto, by }: Roof): string => `${onto} by ${by}`;

export const roofOf = ({ all }: Roofs, id: string): Roof | undefined =>
    all.find((roof) => idOf(roof) === id);

// Along the road, the nearest place he leaves it from.
export const doorOf = ({ from }: Roof, x: number): number =>
    from
        .map((door) => clamp(x, door.from, door.to))
        .sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0] ?? x;

// Where along the roof he can be.
export const spanOf = ({ line }: Roof): { from: number; to: number } => {
    const [first, last] = [line[0], line.at(-1)];
    return { from: (first?.x ?? 0) + INSET, to: (last?.x ?? 0) - INSET };
};

// Where another way passes by the place he is at on this one, both from the same start: undefined when it doesn't.
export const passOver = (
    from: { roof: Roof; way: RoofWay },
    to: { roof: Roof; way: RoofWay },
    part: number,
): number | undefined => {
    const { soles } = from.way.at(part);
    const isOnIt = (at: number): boolean => {
        const other = to.way.at(at).soles;
        return (
            Math.hypot(
                other.x - soles.x,
                other.y - soles.y,
                other.z - soles.z,
            ) <= SAME
        );
    };
    if (
        from.roof.by !== to.roof.by ||
        from.roof.links.length >= to.roof.links.length
    ) {
        return undefined;
    }
    return Array.from({ length: SEARCHES + 1 }, (_, step) =>
        mix(from.way.top, to.way.top, step / SEARCHES),
    ).find(isOnIt);
};

// The way from a point of the road onto a roof: through the garden, then a move after the other, and along the roof
// to its other end. He is at 1.5 halfway through the second part. The other way round, it is the way down.
export class RoofWay {
    // On the roof from this part on.
    readonly top: number;
    readonly #line: Roof['line'];
    readonly #legs: readonly Leg[];
    // Where he gets onto the roof, and its other end.
    readonly #eave: Deep;
    readonly #end: Deep;

    constructor(roof: Roof, { focal }: Eye, x: number) {
        const { line, foot, links } = roof;
        const { from, to } = spanOf(roof);
        const eave = links.at(-1)?.to ?? foot;
        const isLeft = Math.abs(eave.x - from) < Math.abs(eave.x - to);
        this.#line = line;
        this.#eave = eave;
        this.#end = pointAt(line, isLeft ? to : from);
        this.#legs = [
            this.#garden({ x, y: foot.y, z: 0 }, foot, focal),
            ...partsOf(roof),
        ];
        this.top = this.#legs.length;
    }

    // How far on the way he is at a point of the roof, and the other way round.
    partAt(x: number): number {
        const { x: from } = this.#eave;
        return this.top + clamp((x - from) / (this.#end.x - from || 1), 0, 1);
    }

    xAt(part: number): number {
        return mix(this.#eave.x, this.#end.x, clamp(part - this.top, 0, 1));
    }

    // How many steps the part of the way that starts at `leg` takes.
    stepsOf(leg: number, pace: Pace): number {
        return (
            this.#legs[leg]?.steps(pace) ??
            Math.max(1, Math.abs(this.#end.x - this.#eave.x)) / PACES[pace].roof
        );
    }

    // In seconds, from one point of it to another.
    secondsOf(from: number, to: number, pace: Pace): number {
        let steps = 0;
        for (let leg = 0; leg <= this.top; leg++) {
            const part = clamp(to - leg, 0, 1) - clamp(from - leg, 0, 1);
            steps += Math.abs(part) * this.stepsOf(leg, pace);
        }
        return steps / 60;
    }

    at(part: number): Stage {
        const leg = this.#legs[Math.floor(part)];
        return leg
            ? leg.at(part - Math.floor(part))
            : { soles: pointAt(this.#line, this.xAt(part)), walks: true };
    }

    // He looks smaller by as much at every step.
    #garden(start: Deep, foot: Deep, focal: number): Leg {
        const shrinks = 1 + foot.z / focal;
        const long = Math.hypot(foot.x - start.x, foot.z);
        return {
            steps: (pace): number =>
                Math.max(
                    long / PACES[pace].garden,
                    Math.log(shrinks) / SHRINKS,
                ),
            at: (part): Stage => ({
                soles: between(
                    start,
                    foot,
                    shrinks > 1 ? (shrinks ** part - 1) / (shrinks - 1) : part,
                ),
                walks: true,
            }),
        };
    }
}
