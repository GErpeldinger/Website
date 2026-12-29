import { describe, expect, it } from 'vitest';
import { hopTo } from '../../../../assets/game/physics/bound';
import { drawn } from './sampled';

const from = { x: 100, y: 500, z: 200 };

describe('a hop from his feet to his feet', () => {
    it('starts and ends on them, and stays on them until he has bent his knees', () => {
        const { steps, at } = hopTo(from, { x: 160, y: 430, z: 260 });
        const [first, last] = [at(0), at(1)];
        expect(first.posture.feet.map(({ y }) => y)).toEqual([500, 500]);
        expect(first.posture.at).toEqual({ x: 100, y: 465 });
        for (const { y } of last.posture.feet) {
            expect(y).toBeCloseTo(430);
        }
        expect([first.gone, last.gone]).toEqual([0, 1]);
        expect(at(10 / steps).gone).toBeCloseTo(0);
        expect(at(12 / steps).gone).toBeGreaterThan(0);
        expect(at((steps - 9) / steps).gone).toBeCloseTo(1);
        expect(at((steps - 11) / steps).gone).toBeLessThan(1);
    });

    it('goes 20 px over the higher of the two', () => {
        const highest = (y: number): number => {
            const { at } = hopTo(from, { x: 160, y, z: 260 });
            return Math.min(
                ...Array.from({ length: 201 }, (_, step) => {
                    const { posture, gone } = at(step / 200);
                    return posture.feet[0].y + 9 * Math.sin(gone * Math.PI);
                }),
            );
        };
        expect(highest(430)).toBeCloseTo(410, 0);
        expect(highest(540)).toBeCloseTo(480, 0);
    });

    it('is as it is settled', () => {
        const { steps, at } = hopTo(from, { x: 160, y: 430, z: 260 });
        expect({
            steps,
            ...drawn((part) => at(part).posture, 20),
        }).toMatchSnapshot();
    });
});
