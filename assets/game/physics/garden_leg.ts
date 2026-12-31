import type { Deep } from '../ports/scenery';
import { clamp } from './holds';
import { between, PACES, type Leg, type Stage } from './roof_legs';

// He never looks smaller, or bigger, by more than this from a step to the next.
const SHRINKS = 0.034;

// From the road to where he starts to climb, by where he turns. He looks smaller by as much at every step.
export const throughGarden = (
    points: readonly [Deep, ...Deep[]],
    focal: number,
): Leg => {
    let whole = 0;
    let seen = 0;
    const [start, ...ends] = points;
    const parts = ends.map((to, index) => {
        const from = points[index] ?? start;
        const long = Math.hypot(to.x - from.x, to.z - from.z);
        // How much smaller he looks at its end, and how long it looks from the page.
        const shrinks = (focal + to.z) / (focal + from.z);
        const looks =
            (long * (shrinks === 1 ? 1 : Math.log(shrinks) / (shrinks - 1))) /
            (focal + from.z);
        const part = { from, to, shrinks, before: seen, looks };
        whole += long;
        seen += looks;
        return part;
    });
    const fastest = Math.max(
        ...parts.map(
            ({ shrinks, looks }) => Math.abs(Math.log(shrinks)) / looks,
        ),
    );
    return {
        steps: (pace): number =>
            Math.max(whole / PACES[pace].garden, (fastest * seen) / SHRINKS),
        at: (part): Stage => ({
            soles: parts.reduce((soles, { to, shrinks, before, looks }) => {
                const gone = clamp((part * seen - before) / looks, 0, 1);
                return between(
                    soles,
                    to,
                    shrinks === 1
                        ? gone
                        : (shrinks ** gone - 1) / (shrinks - 1),
                );
            }, start),
            walks: true,
        }),
    };
};
