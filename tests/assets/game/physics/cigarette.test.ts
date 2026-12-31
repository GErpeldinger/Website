import { Bodies, Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { Cigarette } from '../../../../assets/game/physics/cigarette';

// A monkey standing at (300, 665), as the world has him, and a "random" that returns what the
// test says, in order.
const monkey = (velocity = { x: 0, y: 0 }): Body => {
    const body = Bodies.rectangle(300, 665, 40, 70);
    Body.setVelocity(body, velocity);
    return body;
};

const sequence =
    (...values: number[]) =>
    (): number =>
        values.shift() ?? 0;

// He lost it, and it lies where it fell.
const lost = (): Cigarette => {
    const cigarette = new Cigarette(1);
    cigarette.lose(monkey(), 1, sequence());
    return cigarette;
};

describe('the cigarette in his mouth', () => {
    it('is lit and shows nothing on the page', () => {
        const cigarette = new Cigarette(1);

        expect(cigarette.state).toBe('lit');
        expect(cigarette.view()).toBeUndefined();
        expect(cigarette.body).toBeUndefined();
    });

    it('cannot be taken or lit', () => {
        const cigarette = new Cigarette(1);

        expect(cigarette.take()).toBeUndefined();
        expect(cigarette.light()).toBe(false);
        expect(cigarette.state).toBe('lit');
    });
});

describe('losing it', () => {
    it('drops a body at his mouth, 14 px in front of him and 2 under his centre', () => {
        const right = new Cigarette(1);
        const left = new Cigarette(1);

        const a = right.lose(monkey(), 1, sequence());
        const b = left.lose(monkey(), -1, sequence());

        expect(a?.position).toEqual({ x: 314, y: 667 });
        expect(b?.position).toEqual({ x: 286, y: 667 });
        expect(right.state).toBe('lying');
        expect(right.body).toBe(a);
    });

    it('throws it with 0.6 of his speed and a random jitter, never downwards', () => {
        const cigarette = new Cigarette(1);

        // x: 0.6 * 10 + (1 - 0.5) * 6; y: min(0.6 * 5, 0) - 3 - 1 * 3; spin (0.75 - 0.5) * 0.6.
        const body = cigarette.lose(
            monkey({ x: 10, y: 5 }),
            1,
            sequence(1, 1, 0.75),
        );

        expect(body?.velocity.x).toBeCloseTo(9);
        expect(body?.velocity.y).toBeCloseTo(-6);
        expect(body?.angularVelocity).toBeCloseTo(0.15);
    });

    it('keeps the upward part of his speed, and is thrown up by at least 3', () => {
        const body = new Cigarette(1).lose(
            monkey({ x: -10, y: -20 }),
            1,
            sequence(0.5, 0, 0.5),
        );

        expect(body?.velocity.x).toBeCloseTo(-6);
        expect(body?.velocity.y).toBeCloseTo(-15);
        expect(body?.angularVelocity).toBeCloseTo(0);
    });

    it('is lost once: he has only the one', () => {
        const cigarette = lost();

        expect(cigarette.lose(monkey(), 1, sequence())).toBeUndefined();
    });

    it('is seen where it lies, turned as it is', () => {
        const cigarette = new Cigarette(1);
        const body = cigarette.lose(monkey(), 1, sequence());
        if (!body) {
            throw new Error('He should have lost it.');
        }
        Body.setPosition(body, { x: 400, y: 690 });
        Body.setAngle(body, 0.4);

        expect(cigarette.view()).toEqual({ x: 400, y: 690, angle: 0.4 });
    });
});

describe('finding it again', () => {
    it('takes the body and leaves it unlit in his mouth', () => {
        const cigarette = new Cigarette(1);
        const body = cigarette.lose(monkey(), 1, sequence());

        expect(cigarette.take()).toBe(body);
        expect(cigarette.state).toBe('unlit');
        expect(cigarette.view()).toBeUndefined();
        expect(cigarette.body).toBeUndefined();
        expect(cigarette.take()).toBeUndefined();
    });

    it('is lit with the lighter, once', () => {
        const cigarette = lost();
        cigarette.take();

        expect(cigarette.light()).toBe(true);
        expect(cigarette.state).toBe('lit');
        expect(cigarette.light()).toBe(false);
    });

    it('cannot be lit while it lies on the floor', () => {
        const cigarette = lost();

        expect(cigarette.light()).toBe(false);
        expect(cigarette.state).toBe('lying');
    });

    it('cannot be lost while it is being lit', () => {
        const cigarette = lost();
        cigarette.take();

        expect(cigarette.lose(monkey(), 1, sequence())).toBeUndefined();
        expect(cigarette.state).toBe('unlit');
    });
});

describe('taking it from him', () => {
    const drawn = { x: 316, y: 660, angle: -0.2 };

    it('is where he had it, still, turned as it was, and no longer lit', () => {
        const cigarette = new Cigarette(1);

        const body = cigarette.give(drawn);

        expect(cigarette.view()).toEqual(drawn);
        expect(cigarette.body).toBe(body);
        expect(body?.speed).toBe(0);
        expect(cigarette.state).toBe('lying');
        cigarette.take();
        expect(cigarette.state).toBe('unlit');
    });

    it('goes for the one he has yet to light', () => {
        const cigarette = lost();
        cigarette.take();

        expect(cigarette.give(drawn)).toBeDefined();
        expect(cigarette.state).toBe('lying');
    });

    it('is refused once he has none', () => {
        const cigarette = lost();
        const { body } = cigarette;

        expect(cigarette.give(drawn)).toBeUndefined();
        expect(cigarette.body).toBe(body);
    });
});

describe('of one twice as big', () => {
    it('falls from his mouth, twice as far from his middle, and is as big for him', () => {
        const body = new Cigarette(2).lose(monkey(), 1, sequence());

        expect(body?.position).toEqual({ x: 328, y: 669 });
        const { min, max } = body?.bounds ?? Bodies.circle(0, 0, 0).bounds;
        expect(max.x - min.x).toBeCloseTo(24);
    });

    it('is as big put back where it lay', () => {
        const body = new Cigarette(2).give({ x: 100, y: 600, angle: 0 });
        const { min, max } = body?.bounds ?? Bodies.circle(0, 0, 0).bounds;
        expect(max.x - min.x).toBeCloseTo(24);
    });
});
