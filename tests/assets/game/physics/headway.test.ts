import { describe, expect, it } from 'vitest';
import { Headway } from '../../../../assets/game/physics/headway';

const SPEED = 6;

// So many steps towards a point, each this much nearer to it.
const walk = (
    headway: Headway,
    steps: number,
    gain: number,
    from = 1000,
): number => {
    let far = from;
    for (let i = 0; i < steps; i++) {
        headway.step(far, SPEED);
        far -= gain;
    }
    return far;
};

describe('his headway', () => {
    it('is lost after a second of getting nowhere', () => {
        const headway = new Headway();

        // The first step only says where he starts from.
        walk(headway, 61, 0);
        expect(headway.isHeldUp).toBe(false);

        walk(headway, 1, 0);
        expect(headway.isHeldUp).toBe(true);
    });

    it('is good at half his speed, not at less', () => {
        const half = new Headway();
        walk(half, 2000, SPEED / 2, 20_000);
        expect(half.isHeldUp).toBe(false);

        // A sixth behind at each step.
        const less = new Headway();
        walk(less, 300, 2.5);
        expect(less.isHeldUp).toBe(false);
        const more = new Headway();
        walk(more, 400, 2.5);
        expect(more.isHeldUp).toBe(true);
    });

    it('does not save up what he ran before', () => {
        const headway = new Headway();
        const far = walk(headway, 100, SPEED);

        walk(headway, 63, 0, far);

        expect(headway.isHeldUp).toBe(true);
    });

    it('is made up for by running on', () => {
        const headway = new Headway();
        const far = walk(headway, 50, 0);

        // Each makes up for one of those.
        const next = walk(headway, 20, SPEED, far);
        walk(headway, 25, 0, next);

        expect(headway.isHeldUp).toBe(false);
    });

    it('is not what he covers again after he was pushed back', () => {
        const headway = new Headway();

        for (let i = 0; i < 40; i++) {
            headway.step(500, SPEED);
            headway.step(500 + SPEED, SPEED);
        }

        expect(headway.isHeldUp).toBe(true);
    });

    it('starts again from where he is left', () => {
        const headway = new Headway();
        walk(headway, 70, 0, 100);

        headway.forget();
        expect(headway.isHeldUp).toBe(false);

        // Further away, he gains on it all the same.
        walk(headway, 80, SPEED, 900);
        expect(headway.isHeldUp).toBe(false);
    });
});
