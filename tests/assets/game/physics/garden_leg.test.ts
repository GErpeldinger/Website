import { describe, expect, it } from 'vitest';
import { throughGarden } from '../../../../assets/game/physics/garden_leg';
import type { Deep } from '../../../../assets/game/ports/scenery';

const FOCAL = 1000;
// He gets small sooner.
const NEAR = 50;
const deep = (x: number, z: number): Deep => ({ x, y: 700, z });
const [START, TURN, FOOT] = [deep(100, 0), deep(400, 400), deep(700, 800)];
const sizeAt = (at: Deep): number => FOCAL / (FOCAL + at.z);
const near = ({ x, y, z }: Deep): object => ({
    x: expect.closeTo(x) as number,
    y,
    z: expect.closeTo(z) as number,
});

describe('the way through the garden', () => {
    it('goes from the road to where he climbs, on his feet', () => {
        const leg = throughGarden([START, FOOT], FOCAL);
        expect(leg.at(0)).toEqual({ soles: START, walks: true });
        expect(leg.at(1)).toEqual({ soles: near(FOOT), walks: true });
    });

    it('has him look smaller by as much at every step', () => {
        const leg = throughGarden([START, FOOT], FOCAL);
        const sizes = [0, 0.25, 0.5, 0.75, 1].map((part) =>
            sizeAt(leg.at(part).soles),
        );
        for (const [index, size] of sizes.slice(1).entries()) {
            expect(size / (sizes[index] ?? 0)).toBeCloseTo((1 / 1.8) ** 0.25);
        }
    });

    it('goes at an even pace where he gets no smaller', () => {
        const flat = throughGarden([deep(100, 400), deep(500, 400)], FOCAL);
        expect(flat.at(0.25).soles).toEqual(near(deep(200, 400)));
        // 400 px, of 5 px a step.
        expect(flat.steps('walk')).toBeCloseTo(80);
    });

    it('takes as many steps as it is long, but gets no smaller too fast', () => {
        const long = throughGarden([START, deep(1700, 300)], FOCAL);
        expect(long.steps('walk')).toBeCloseTo(Math.hypot(1600, 300) / 5);
        expect(long.steps('run')).toBeCloseTo(Math.hypot(1600, 300) / 15);
        const ahead = throughGarden([START, deep(100, 1000)], NEAR);
        expect(ahead.steps('chase')).toBeCloseTo(Math.log(21) / 0.034);
    });

    it('is the same with a turn on its line as without', () => {
        const [one, two] = [
            throughGarden([START, FOOT], FOCAL),
            throughGarden([START, TURN, FOOT], FOCAL),
        ];
        for (const part of [0, 0.2, 0.5, 0.8, 1]) {
            expect(two.at(part).soles).toEqual(near(one.at(part).soles));
        }
        expect(two.steps('walk')).toBeCloseTo(one.steps('walk'));
        expect(two.steps('run')).toBeCloseTo(one.steps('run'));
    });

    it('goes by where he turns, each part as long as it looks from the page', () => {
        const [back, aside] = [deep(100, 1000), deep(1100, 1000)];
        const leg = throughGarden([START, back, aside], FOCAL);
        // 1000 px on the first part, that look log 2 as long, then 1000 that look half as long.
        const turn = Math.log(2) / (Math.log(2) + 0.5);
        expect(leg.at(turn).soles).toEqual(near(back));
        expect(leg.at(turn / 2).soles).toEqual(
            near(deep(100, (Math.SQRT2 - 1) * FOCAL)),
        );
        expect(leg.at((turn + 1) / 2).soles).toEqual(near(deep(600, 1000)));
        expect(leg.at(1).soles).toEqual(near(aside));
        expect(leg.steps('walk')).toBeCloseTo(400);
        // He gets smaller on the first part alone, and no faster there than anywhere else.
        expect(leg.steps('chase')).toBeCloseTo(2000 / 15);
    });

    it('gets no smaller too fast on any of its parts', () => {
        const leg = throughGarden(
            [START, deep(100, 1000), deep(130, 1000)],
            NEAR,
        );
        const count = leg.steps('chase');
        const [one, two] = [1 / count, 2 / count].map(
            (part) => NEAR + leg.at(part).soles.z,
        ) as [number, number];
        expect(Math.log(two / one)).toBeCloseTo(0.034);
        // Nearer, he gets bigger, as fast at most.
        const back = throughGarden([deep(100, 1000), START], NEAR);
        expect(back.steps('chase')).toBeCloseTo(Math.log(21) / 0.034);
    });
});
