import { describe, expect, it } from 'vitest';
import { Progress } from '../../../../assets/game/physics/progress';

// What the body does of it, in a page, is in monkey_body.test.ts.
const walking = (from = 300, to = 500): Progress => {
    const progress = new Progress();
    progress.start({ x: from, y: 0 }, to, Math.abs(to - from));
    return progress;
};
// Whether he has to hop, at each of so many steps on the spot.
const stuck = (progress: Progress, steps: number, x = 300): boolean[] =>
    Array.from({ length: steps }, () => progress.walk(1, x));

describe('his progress on foot', () => {
    it('has him hop on the 23rd step that got him nowhere, and blocked after three', () => {
        const progress = walking();
        const once = [...Array<boolean>(22).fill(false), true];

        expect(stuck(progress, 23)).toEqual(once);
        expect(stuck(progress, 23)).toEqual(once);
        expect(progress.isBlocked).toBe(false);
        expect(stuck(progress, 23)).toEqual(once);
        expect(progress.isBlocked).toBe(true);
    });

    it('is half a px further than ever, or another way', () => {
        const progress = walking();
        stuck(progress, 22);
        expect(progress.walk(1, 300.5)).toBe(false);
        stuck(progress, 22, 300.5);
        expect(progress.walk(-1, 300.5)).toBe(false);
        expect(progress.walk(-1, 300)).toBe(false);
        for (let i = 0; i < 22; i++) {
            expect(progress.walk(-1, 299.6)).toBe(false);
        }
        expect(progress.walk(-1, 299.6)).toBe(true);
    });

    it('starts over when he does', () => {
        const progress = walking();
        stuck(progress, 3 * 23);
        progress.startOver();

        expect(progress.isBlocked).toBe(false);
        expect(stuck(progress, 22)).not.toContain(true);
    });
});

describe('his progress in the air', () => {
    const swims = (progress: Progress, steps: number, far: number): void => {
        for (let i = 0; i < steps; i++) {
            progress.swim(far);
        }
    };

    it('is half a px nearer than ever', () => {
        const progress = walking();
        swims(progress, 68, 200);
        progress.swim(199.5);
        swims(progress, 68, 199.1);
        expect(progress.isBlocked).toBe(false);
        progress.swim(199.1);
        expect(progress.isBlocked).toBe(true);
    });

    it('counts from where he was carried to', () => {
        const progress = walking();
        swims(progress, 69, 200);
        progress.startFrom(400);
        expect(progress.isBlocked).toBe(false);
        swims(progress, 1, 399.5);
        swims(progress, 68, 399.5);
        expect(progress.isBlocked).toBe(false);
    });
});
