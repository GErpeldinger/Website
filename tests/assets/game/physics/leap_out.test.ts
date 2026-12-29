import { describe, expect, it } from 'vitest';
import {
    arrive,
    isTaken,
    leapOut,
    secondsOut,
    type LeapOut,
} from '../../../../assets/game/physics/leap_out';
import type { Grasp } from '../../../../assets/game/physics/strokes';
import type { Deep } from '../../../../assets/game/ports/scenery';
import { drawn } from './sampled';

const graspAt = (x: number, y: number): Grasp => ({
    at: { x, y },
    hands: [
        { x: x - 10, y },
        { x: x + 10, y },
    ],
});
const ROOF: Deep = { x: 100, y: 500, z: 600 };

const leap = (x: number, y: number): LeapOut => {
    const found = leapOut(ROOF, graspAt(x, y), { x, y });
    if (!found) {
        throw new Error('It is out of his reach.');
    }
    return found;
};

describe('a leap out of the picture', () => {
    it('comes from the roof to the page, all the way through', () => {
        const { at } = leap(200, 400);
        expect(at(0).soles).toEqual({ x: 100, y: 500, z: 600 });
        const { soles } = at(1);
        expect(soles.z).toBe(0);
        expect(soles.x).toBeCloseTo(200);
        // His chest just over the edge.
        expect(soles.y).toBeCloseTo(400 - 6 + 35);
    });

    it('stays on the roof as he gathers himself, his feet still', () => {
        const { steps, at } = leap(200, 400);
        for (const step of [0, 8, 16, 24]) {
            const { soles, posture, walks } = at(step / steps);
            expect(soles.z).toBeCloseTo(600);
            expect(walks).toBe(false);
            expect(posture?.feet).toEqual([
                { x: 93, y: 500 },
                { x: 107, y: 500 },
            ]);
        }
    });

    it('takes an edge over his feet by his hands, and lands on one under them', () => {
        expect(isTaken(ROOF, { y: 499 })).toBe(true);
        expect(isTaken(ROOF, { y: 500 })).toBe(false);
        expect(leap(200, 400).at(1).posture?.hands).toEqual(
            graspAt(200, 400).hands,
        );
        const { soles } = leap(200, 560).at(1);
        expect(soles.y).toBeCloseTo(560 - 0.5);
    });

    it('is none too high, nor too far aside', () => {
        const can = (x: number, y: number): boolean =>
            secondsOut(ROOF, { x, y }) !== undefined;
        expect(can(100, 180)).toBe(true);
        expect(can(100, 179)).toBe(false);
        expect(can(400, 400)).toBe(true);
        expect(can(-200, 400)).toBe(true);
        expect(can(401, 400)).toBe(false);
        expect(can(-201, 400)).toBe(false);
        expect(
            leapOut(ROOF, graspAt(100, 179), { x: 100, y: 179 }),
        ).toBeUndefined();
    });

    it('takes as long as he is told it does, and never less than what doesn’t jolt', () => {
        for (const y of [200, 400, 560]) {
            const { steps } = leap(200, y);
            expect(secondsOut(ROOF, { x: 200, y })).toBeCloseTo(steps / 60);
            expect(steps).toBeGreaterThanOrEqual(24 + 46);
        }
        expect(leap(200, 200).steps).toBeGreaterThan(leap(200, 480).steps);
    });

    it.each([
        ['onto an edge over him', 400],
        ['high', 200],
        ['down onto his feet', 560],
    ])('is as it is settled: %s', (_name, y) => {
        const { steps, at } = leap(200, y);
        expect({
            steps,
            ...drawn((part) => {
                const { posture } = at(part);
                if (!posture) {
                    throw new Error('He does nothing.');
                }
                return posture;
            }, 24),
        }).toMatchSnapshot();
    });
});

describe('his arrival on the page', () => {
    it.each([true, false])('is as it is settled, by his hands: %s', (taken) => {
        const { steps, at } = arrive(
            graspAt(200, 400),
            { x: 206, y: 402 },
            { sink: 4, taken },
        );
        expect({ steps, ...drawn(at) }).toMatchSnapshot();
        const { feet } = at(1);
        for (const { y } of feet) {
            expect(Math.abs(y - 406)).toBeLessThan(1);
        }
    });

    it('goes on from where the leap ends', () => {
        const [to, soles] = [graspAt(200, 400), { x: 200, y: 400 }];
        const ends = leap(200, 400).at(1).posture;
        const starts = arrive(to, soles, { sink: 0, taken: true }).at(0);
        expect(starts.at.x).toBeCloseTo(ends?.at.x ?? 0);
        expect(starts.at.y).toBeCloseTo(ends?.at.y ?? 0);
        expect(starts.hands).toEqual(ends?.hands);
    });
});
