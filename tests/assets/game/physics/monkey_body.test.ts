import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { MonkeyBody } from '../../../../assets/game/physics/monkey_body';

// The body is stepped by hand: each test sets what the engine would have left in it, so that
// every threshold is tried on both sides, with no physics in between. The floor is at 700, and
// he stands on it at 300.
const FLOOR = 700;

const standing = (): MonkeyBody => new MonkeyBody(300, FLOOR);

// Somewhere in the air, moving as `velocity` says.
const lift = (monkey: MonkeyBody, vy: number, vx = 0): void => {
    Body.setPosition(monkey.body, { x: monkey.body.position.x, y: 300 });
    Body.setVelocity(monkey.body, { x: vx, y: vy });
};

const land = (monkey: MonkeyBody): void => {
    Body.setPosition(monkey.body, { x: monkey.body.position.x, y: 665 });
    Body.setVelocity(monkey.body, { x: 0, y: 0 });
};

describe('what the body says of itself', () => {
    it('is the body’s centre, a copy that does not move him', () => {
        const monkey = standing();
        const at = monkey.position;

        expect(at.x).toBeCloseTo(300);
        expect(at.y).toBeCloseTo(665);
        at.x = 0;
        expect(monkey.position.x).toBeCloseTo(300);
    });

    it('turns, moves and spins as the body does', () => {
        const monkey = standing();
        Body.setAngle(monkey.body, 0.3);
        Body.setVelocity(monkey.body, { x: 3, y: 4 });
        Body.setAngularVelocity(monkey.body, 0.07);

        expect(monkey.angle).toBeCloseTo(0.3);
        expect(monkey.speed).toBeCloseTo(5);
        expect(monkey.angularSpeed).toBeCloseTo(0.07);
    });

    it('stands on his feet on the floor, still', () => {
        const monkey = standing();

        expect(monkey.grounded).toBe(true);
        expect(monkey.destination).toBeUndefined();
        expect(monkey.heading).toBe(0);
        expect(monkey.blocked).toBe(false);
        expect(monkey.tumbling).toBe(false);
    });

    it('is not on his feet while he falls or rises, however near the floor', () => {
        const monkey = standing();

        Body.setVelocity(monkey.body, { x: 0, y: 0.5 });
        expect(monkey.grounded).toBe(true);
        Body.setVelocity(monkey.body, { x: 0, y: 1 });
        expect(monkey.grounded).toBe(false);
        Body.setVelocity(monkey.body, { x: 0, y: -1 });
        expect(monkey.grounded).toBe(false);
    });

    it('is on his feet at the floor when his soles are within 6 px of it, and not higher up when quick', () => {
        const monkey = standing();
        Body.setVelocity(monkey.body, { x: 3, y: 0 });

        // His soles are 35 px under his centre.
        Body.setPosition(monkey.body, { x: 300, y: 659 });
        expect(monkey.grounded).toBe(true);
        Body.setPosition(monkey.body, { x: 300, y: 658.9 });
        expect(monkey.grounded).toBe(false);
        Body.setPosition(monkey.body, { x: 300, y: 600 });
        expect(monkey.grounded).toBe(false);
    });

    it('is on his feet in the air only when the world says something holds him up', () => {
        const monkey = standing();
        lift(monkey, 0);
        expect(monkey.grounded).toBe(false);

        monkey.support(true);
        expect(monkey.grounded).toBe(true);

        monkey.support(false);
        expect(monkey.grounded).toBe(false);
    });
});

describe('where his head and feet are', () => {
    it('has his top 35 px above his centre', () => {
        expect(standing().top).toBeCloseTo(630);
    });

    it('is on the floor when his soles are within 8 px of it, whatever his speed', () => {
        const monkey = standing();
        lift(monkey, -9);

        Body.setPosition(monkey.body, { x: 300, y: 657 });
        expect(monkey.onFloor).toBe(true);
        Body.setPosition(monkey.body, { x: 300, y: 656.9 });
        expect(monkey.onFloor).toBe(false);
    });
});

describe('leaping', () => {
    it('throws him at the speed asked, forgetting where he was walking to', () => {
        const monkey = standing();
        monkey.goTo(600, 3);

        monkey.launch(4, -10);

        expect(monkey.body.velocity).toEqual({ x: 4, y: -10 });
        expect(monkey.destination).toBeUndefined();
        expect(monkey.leaping).toBe(true);
    });

    it('is not a tumble, however fast he goes up', () => {
        const monkey = standing();
        monkey.launch(0, -14);
        lift(monkey, -14);

        monkey.afterStep(false);

        expect(monkey.tumbling).toBe(false);
    });

    it('lasts until he is on his feet again', () => {
        const monkey = standing();
        monkey.launch(0, -10);
        lift(monkey, -3);
        monkey.afterStep(false);
        expect(monkey.leaping).toBe(true);

        land(monkey);
        monkey.afterStep(false);

        expect(monkey.leaping).toBe(false);
    });

    it('ends in the hand', () => {
        const monkey = standing();
        monkey.launch(0, -10);

        monkey.afterStep(true);

        expect(monkey.leaping).toBe(false);
    });

    it('ends when something else throws him', () => {
        const monkey = standing();
        monkey.launch(0, -10);

        monkey.struck();

        expect(monkey.leaping).toBe(false);
        lift(monkey, -12);
        monkey.afterStep(false);
        expect(monkey.tumbling).toBe(true);
    });

    it('does not keep him from tumbling when he is thrown after landing', () => {
        const monkey = standing();
        monkey.launch(0, -10);
        land(monkey);
        monkey.afterStep(false);

        lift(monkey, -12);
        monkey.afterStep(false);

        expect(monkey.tumbling).toBe(true);
    });
});

describe('walking', () => {
    it('sets his speed towards the goal, keeping what he falls at', () => {
        const right = standing();
        right.goTo(500, 3);
        Body.setVelocity(right.body, { x: 0, y: 0.5 });
        right.beforeStep(false);

        expect(right.body.velocity.x).toBe(3);
        expect(right.body.velocity.y).toBe(0.5);
        expect(right.heading).toBe(1);
        expect(right.destination).toBe(500);

        const left = standing();
        left.goTo(100, 6.5);
        left.beforeStep(false);

        expect(left.body.velocity.x).toBe(-6.5);
        expect(left.heading).toBe(-1);
    });

    it('does nothing without a goal', () => {
        const monkey = standing();
        Body.setVelocity(monkey.body, { x: 1, y: 0 });

        monkey.beforeStep(false);

        expect(monkey.body.velocity.x).toBe(1);
    });

    it('does not walk while the visitor holds him, nor in the air', () => {
        const held = standing();
        held.goTo(500, 3);
        Body.setAngle(held.body, 0.5);
        held.beforeStep(true);

        expect(held.body.velocity.x).toBe(0);
        expect(held.body.angle).toBeCloseTo(0.5);

        const flying = standing();
        flying.goTo(500, 3);
        lift(flying, 5);
        flying.beforeStep(false);

        expect(flying.body.velocity.x).toBe(0);
    });

    it('arrives within 10 px of the goal, stops there, and keeps falling if he was', () => {
        const near = standing();
        near.goTo(310, 3);
        Body.setVelocity(near.body, { x: 2, y: 0.5 });
        near.beforeStep(false);

        expect(near.destination).toBeUndefined();
        expect(near.heading).toBe(0);
        expect(near.body.velocity.x).toBe(0);
        expect(near.body.velocity.y).toBe(0.5);

        const nearLeft = standing();
        nearLeft.goTo(290, 3);
        nearLeft.beforeStep(false);
        expect(nearLeft.destination).toBeUndefined();

        const far = standing();
        far.goTo(310.5, 3);
        far.beforeStep(false);
        expect(far.destination).toBe(310.5);
        expect(far.body.velocity.x).toBe(3);

        const farLeft = standing();
        farLeft.goTo(289.5, 3);
        farLeft.beforeStep(false);
        expect(farLeft.destination).toBe(289.5);
    });

    it('heads left for a goal on the spot he stands on, which he is already at', () => {
        const monkey = standing();

        monkey.goTo(300, 3);

        expect(monkey.heading).toBe(-1);
    });

    it('heads the way of the goal, not the way he last went', () => {
        const monkey = standing();
        monkey.goTo(500, 3);
        expect(monkey.heading).toBe(1);

        monkey.goTo(100, 3);
        expect(monkey.heading).toBe(-1);
    });

    it('stops where he is when halted, whatever he was doing', () => {
        const monkey = standing();
        monkey.goTo(500, 3);
        monkey.beforeStep(false);
        Body.setVelocity(monkey.body, { x: 3, y: 0.5 });

        monkey.halt();

        expect(monkey.destination).toBeUndefined();
        expect(monkey.heading).toBe(0);
        expect(monkey.body.velocity.x).toBe(0);
        expect(monkey.body.velocity.y).toBe(0.5);
    });
});

describe('the walls closing on him', () => {
    const sideMask = (monkey: MonkeyBody): number =>
        (monkey.body.collisionFilter.mask ?? 0) & 2;

    it('only once they are wanted and he is inside, and they stay while they are wanted', () => {
        const monkey = standing();

        monkey.closeIn(true, false);
        expect(sideMask(monkey)).toBe(0);
        monkey.closeIn(false, true);
        expect(sideMask(monkey)).toBe(0);

        monkey.closeIn(true, true);
        expect(sideMask(monkey)).toBe(2);
        monkey.closeIn(true, false);
        expect(sideMask(monkey)).toBe(2);

        monkey.closeIn(false, true);
        expect(sideMask(monkey)).toBe(0);
    });

    it('leaves his filter alone when nothing changes', () => {
        const monkey = standing();
        const filter = monkey.body.collisionFilter;

        monkey.closeIn(false, true);
        expect(monkey.body.collisionFilter).toBe(filter);
        monkey.closeIn(true, true);
        const closed = monkey.body.collisionFilter;
        monkey.closeIn(true, true);

        expect(monkey.body.collisionFilter).toBe(closed);
    });

    it('go with the loose pieces’ passing: the mask follows both', () => {
        const monkey = standing();
        monkey.passThrough(true);
        monkey.closeIn(true, true);
        expect(monkey.body.collisionFilter.mask).toBe(1 | 2 | 32);

        monkey.passThrough(false);
        expect(monkey.body.collisionFilter.mask).toBe(1 | 2 | 32);
        monkey.rejoin(() => false);
        expect(monkey.body.collisionFilter.mask).toBe(1 | 2 | 4 | 8 | 32);

        monkey.closeIn(false, true);
        expect(monkey.body.collisionFilter.mask).toBe(1 | 4 | 8 | 32);
    });
});

describe('being put somewhere', () => {
    it('stands him upright and still at the point, with nothing left to walk to', () => {
        const monkey = standing();
        monkey.goTo(500, 3);
        Body.setAngle(monkey.body, 1);
        Body.setVelocity(monkey.body, { x: 5, y: 7 });
        Body.setAngularVelocity(monkey.body, 0.4);

        monkey.placeAt({ x: 120, y: 45 });

        expect(monkey.position).toEqual({ x: 120, y: 45 });
        expect(monkey.angle).toBe(0);
        expect(monkey.body.velocity).toEqual({ x: 0, y: 0 });
        expect(monkey.body.angularVelocity).toBe(0);
        expect(monkey.destination).toBeUndefined();
    });
});

// What he does when something is in the way: his step gets him nowhere, so after 22 of them in a
// row he hops, and after three hops that got him nowhere the way is blocked.
describe('being stuck', () => {
    // A step with no progress, since the body is not moved.
    const stuck = (monkey: MonkeyBody, steps: number): void => {
        for (let i = 0; i < steps; i++) {
            monkey.beforeStep(false);
        }
    };

    it('hops on the 23rd step that got him nowhere, still going on', () => {
        const monkey = standing();
        monkey.goTo(500, 3);

        stuck(monkey, 22);
        expect(monkey.body.velocity.y).toBe(0);

        stuck(monkey, 1);
        expect(monkey.body.velocity.y).toBe(-9);
        expect(monkey.body.velocity.x).toBe(3);
    });

    it('hops towards the goal on the left too', () => {
        const monkey = standing();
        monkey.goTo(100, 3);

        stuck(monkey, 23);

        expect(monkey.body.velocity).toEqual({ x: -3, y: -9 });
    });

    it('counts the next hop from zero again', () => {
        const monkey = standing();
        monkey.goTo(500, 3);
        stuck(monkey, 23);
        land(monkey);

        stuck(monkey, 22);
        expect(monkey.body.velocity.y).toBe(0);
        stuck(monkey, 1);
        expect(monkey.body.velocity.y).toBe(-9);
    });

    it('is blocked after three hops in a row, and not before', () => {
        const monkey = standing();
        monkey.goTo(500, 3);

        for (let hop = 1; hop <= 3; hop++) {
            expect(monkey.blocked).toBe(false);
            stuck(monkey, 23);
            land(monkey);
        }

        expect(monkey.blocked).toBe(true);
    });

    it('counts a step that moved him by half a pixel as progress, a smaller one as none', () => {
        const small = standing();
        small.goTo(500, 3);
        stuck(small, 22);
        Body.setPosition(small.body, { x: 300.49, y: 665 });
        stuck(small, 1);
        expect(small.body.velocity.y).toBe(-9);

        const half = standing();
        half.goTo(500, 3);
        stuck(half, 22);
        Body.setPosition(half.body, { x: 300.5, y: 665 });
        stuck(half, 1);
        expect(half.body.velocity.y).toBe(0);
        // Progress starts the count again.
        stuck(half, 22);
        expect(half.body.velocity.y).toBe(0);
        stuck(half, 1);
        expect(half.body.velocity.y).toBe(-9);
    });

    it('does not count a step back as progress, nor one past the goal’s side', () => {
        const right = standing();
        right.goTo(500, 3);
        stuck(right, 22);
        Body.setPosition(right.body, { x: 299, y: 665 });
        stuck(right, 1);
        expect(right.body.velocity.y).toBe(-9);

        const left = standing();
        left.goTo(100, 3);
        stuck(left, 22);
        Body.setPosition(left.body, { x: 301, y: 665 });
        stuck(left, 1);
        expect(left.body.velocity.y).toBe(-9);
    });

    it('counts a step towards the goal on the left as progress', () => {
        const monkey = standing();
        monkey.goTo(100, 3);
        stuck(monkey, 22);
        Body.setPosition(monkey.body, { x: 299.5, y: 665 });
        stuck(monkey, 1);

        expect(monkey.body.velocity.y).toBe(0);
    });

    it('counts only getting further than before as progress, so being pushed back and forth is none', () => {
        const monkey = standing();
        monkey.goTo(500, 3);
        Body.setPosition(monkey.body, { x: 310, y: 665 });
        stuck(monkey, 1);

        for (let i = 0; i < 11; i++) {
            Body.setPosition(monkey.body, { x: 306, y: 665 });
            stuck(monkey, 1);
            Body.setPosition(monkey.body, { x: 310, y: 665 });
            stuck(monkey, 1);
        }
        expect(monkey.body.velocity.y).toBe(0);
        Body.setPosition(monkey.body, { x: 306, y: 665 });
        stuck(monkey, 1);

        expect(monkey.body.velocity.y).toBe(-9);
    });

    it('starts again from where he is when pushed past the goal, which turns him round', () => {
        const monkey = standing();
        monkey.goTo(500, 3);
        stuck(monkey, 22);

        Body.setPosition(monkey.body, { x: 520, y: 665 });
        stuck(monkey, 1);
        expect(monkey.body.velocity.x).toBe(-3);
        stuck(monkey, 22);
        expect(monkey.body.velocity.y).toBe(0);
        stuck(monkey, 1);

        expect(monkey.body.velocity.y).toBe(-9);
    });

    it('forgets the hops that got him nowhere once he moves', () => {
        const monkey = standing();
        monkey.goTo(500, 3);
        for (let hop = 1; hop <= 2; hop++) {
            stuck(monkey, 23);
            land(monkey);
        }
        Body.setPosition(monkey.body, { x: 310, y: 665 });
        stuck(monkey, 1);
        for (let hop = 1; hop <= 2; hop++) {
            stuck(monkey, 23);
            land(monkey);
        }

        expect(monkey.blocked).toBe(false);
    });

    it('starts over with a new goal, or when halted', () => {
        const goal = standing();
        goal.goTo(500, 3);
        for (let hop = 1; hop <= 2; hop++) {
            stuck(goal, 23);
            land(goal);
        }
        stuck(goal, 10);
        goal.goTo(500, 3);
        stuck(goal, 22);
        expect(goal.body.velocity.y).toBe(0);
        stuck(goal, 1);
        land(goal);
        stuck(goal, 23);
        land(goal);
        expect(goal.blocked).toBe(false);

        const halted = standing();
        halted.goTo(500, 3);
        for (let hop = 1; hop <= 2; hop++) {
            stuck(halted, 23);
            land(halted);
        }
        stuck(halted, 10);
        halted.halt();
        halted.goTo(500, 3);
        halted.halt();
        halted.goTo(500, 3);
        stuck(halted, 22);
        expect(halted.body.velocity.y).toBe(0);
        stuck(halted, 1);
        land(halted);
        stuck(halted, 23);
        land(halted);
        expect(halted.blocked).toBe(false);
    });

    it('measures progress from where the goal was set', () => {
        const monkey = standing();
        Body.setPosition(monkey.body, { x: 400, y: 665 });
        monkey.goTo(600, 3);

        stuck(monkey, 22);
        expect(monkey.body.velocity.y).toBe(0);
        stuck(monkey, 1);
        expect(monkey.body.velocity.y).toBe(-9);
    });
});

describe('standing up', () => {
    it('straightens out quickly on his feet: the angle by a fifth and the spin by 3 tenths each step', () => {
        const monkey = standing();
        Body.setAngle(monkey.body, 0.5);
        Body.setAngularVelocity(monkey.body, 0.1);

        monkey.beforeStep(false);

        expect(monkey.body.angle).toBeCloseTo(0.4);
        expect(monkey.body.angularVelocity).toBeCloseTo(0.07);
    });

    it('straightens out slowly in the air, and keeps spinning', () => {
        const monkey = standing();
        lift(monkey, 5);
        Body.setAngle(monkey.body, 0.5);
        Body.setAngularVelocity(monkey.body, 0.1);

        monkey.beforeStep(false);

        expect(monkey.body.angle).toBeCloseTo(0.485);
        expect(monkey.body.angularVelocity).toBeCloseTo(0.1);
    });

    it('is left alone in the hand', () => {
        const monkey = standing();
        lift(monkey, 5);
        Body.setAngle(monkey.body, 0.5);

        monkey.beforeStep(true);

        expect(monkey.body.angle).toBeCloseTo(0.5);
    });
});

describe('landing', () => {
    const fall = (monkey: MonkeyBody, steps: number): void => {
        for (let i = 0; i < steps; i++) {
            lift(monkey, 2);
            expect(monkey.afterStep(false)).toBeUndefined();
        }
    };

    it('is noticed after 6 steps in the air, with the fastest he came down', () => {
        const monkey = standing();
        lift(monkey, -4);
        monkey.afterStep(false);
        for (const vy of [2, 9, 4, 3, 1]) {
            lift(monkey, vy);
            expect(monkey.afterStep(false)).toBeUndefined();
        }

        land(monkey);

        expect(monkey.afterStep(false)).toEqual({ speed: 9 });
    });

    it('is not a landing after 5 steps, a hop', () => {
        const monkey = standing();
        fall(monkey, 5);

        land(monkey);

        expect(monkey.afterStep(false)).toBeUndefined();
    });

    it('happens once, and counts again from the next fall', () => {
        const monkey = standing();
        fall(monkey, 6);
        land(monkey);
        expect(monkey.afterStep(false)).toEqual({ speed: 2 });
        expect(monkey.afterStep(false)).toBeUndefined();

        fall(monkey, 5);
        land(monkey);
        expect(monkey.afterStep(false)).toBeUndefined();
    });

    it('does not count a rise as a fall', () => {
        const monkey = standing();
        for (let i = 0; i < 6; i++) {
            lift(monkey, -3);
            monkey.afterStep(false);
        }

        land(monkey);

        expect(monkey.afterStep(false)).toEqual({ speed: 0 });
    });

    it('is not one when the visitor puts him down, and starts the count over', () => {
        const monkey = standing();
        fall(monkey, 6);

        land(monkey);
        expect(monkey.afterStep(true)).toBeUndefined();
        land(monkey);
        expect(monkey.afterStep(false)).toBeUndefined();
    });

    it('forgets a fall in the hand', () => {
        const monkey = standing();
        fall(monkey, 3);
        lift(monkey, 8);
        monkey.afterStep(true);
        fall(monkey, 3);

        land(monkey);

        expect(monkey.afterStep(false)).toBeUndefined();
    });
});

describe('tumbling', () => {
    it('starts when he flies faster than a hop, at 10 px per step', () => {
        const slow = standing();
        lift(slow, -9.99);
        slow.afterStep(false);
        expect(slow.tumbling).toBe(false);

        const fast = standing();
        lift(fast, -10);
        fast.afterStep(false);
        expect(fast.tumbling).toBe(true);
    });

    it('goes on while he is in the air, however slow', () => {
        const monkey = standing();
        lift(monkey, -12);
        monkey.afterStep(false);

        lift(monkey, -3);
        monkey.afterStep(false);

        expect(monkey.tumbling).toBe(true);
    });

    it('ends after 10 steps on his feet in a row', () => {
        const monkey = standing();
        lift(monkey, -12);
        monkey.afterStep(false);

        land(monkey);
        for (let i = 0; i < 9; i++) {
            monkey.afterStep(false);
            expect(monkey.tumbling).toBe(true);
        }
        monkey.afterStep(false);

        expect(monkey.tumbling).toBe(false);
    });

    it('counts the steps on his feet from the last time he left them', () => {
        const monkey = standing();
        lift(monkey, -12);
        monkey.afterStep(false);
        land(monkey);
        for (let i = 0; i < 9; i++) {
            monkey.afterStep(false);
        }
        lift(monkey, -3);
        monkey.afterStep(false);

        land(monkey);
        for (let i = 0; i < 9; i++) {
            monkey.afterStep(false);
        }

        expect(monkey.tumbling).toBe(true);
    });

    it('stays off while he walks on his feet', () => {
        const monkey = standing();
        Body.setVelocity(monkey.body, { x: 11, y: 0 });

        monkey.afterStep(false);

        expect(monkey.tumbling).toBe(false);
    });

    it('ends in the hand', () => {
        const monkey = standing();
        lift(monkey, -12);
        monkey.afterStep(false);

        monkey.afterStep(true);

        expect(monkey.tumbling).toBe(false);
    });
});

describe('passing through the loose pieces', () => {
    const LOOSE = 8;
    const mask = (monkey: MonkeyBody): number =>
        monkey.body.collisionFilter.mask ?? 0;

    it('collides with every kind of piece to begin with', () => {
        expect(mask(standing()) & LOOSE).toBe(LOOSE);
    });

    it('stops colliding with the loose pieces, and only with them, once told to', () => {
        const monkey = standing();

        monkey.passThrough(true);

        expect(mask(monkey)).toBe(1 | 4 | 32);
        expect(monkey.body.collisionFilter.category).toBe(16);
    });

    it('keeps passing while the loose pieces are in the way after he is told to stop', () => {
        const monkey = standing();
        monkey.passThrough(true);
        monkey.passThrough(false);

        monkey.rejoin(() => true);
        monkey.rejoin(() => true);

        expect(mask(monkey) & LOOSE).toBe(0);
    });

    it('collides again at the first step nothing is in the way', () => {
        const monkey = standing();
        monkey.passThrough(true);
        monkey.passThrough(false);
        monkey.rejoin(() => true);

        monkey.rejoin(() => false);

        expect(monkey.body.collisionFilter).toEqual(
            standing().body.collisionFilter,
        );
        // Done: nothing is looked at any more.
        monkey.rejoin(() => {
            throw new Error('Nothing was left to check.');
        });
    });

    it('looks at the pinned pieces too when he passed through them in zero gravity', () => {
        const asked: boolean[] = [];
        const ask = (walled: boolean): boolean[] => {
            const monkey = standing();
            monkey.closeIn(walled, true);
            monkey.passThrough(true);
            monkey.passThrough(false);
            monkey.rejoin((pinned) => {
                asked.push(pinned);
                return true;
            });
            return asked.splice(0);
        };

        expect(ask(true)).toEqual([true]);
        expect(ask(false)).toEqual([false]);
    });

    it('does not look for loose pieces while he is still told to pass', () => {
        const monkey = standing();
        monkey.passThrough(true);

        monkey.rejoin(() => {
            throw new Error('He is still passing.');
        });

        expect(mask(monkey) & LOOSE).toBe(0);
    });

    it('does not look for loose pieces when he never passed', () => {
        const monkey = standing();

        monkey.passThrough(false);
        monkey.rejoin(() => {
            throw new Error('He never passed.');
        });

        expect(mask(monkey) & LOOSE).toBe(LOOSE);
    });

    it('goes on passing when told to again before he was clear', () => {
        const monkey = standing();
        monkey.passThrough(true);
        monkey.passThrough(false);

        monkey.passThrough(true);
        monkey.rejoin(() => {
            throw new Error('He is passing again.');
        });

        expect(mask(monkey) & LOOSE).toBe(0);
    });
});

// In zero gravity he paddles through the air: the world says so at each step, and he goes for
// the goal's point, not only its x, at 0.6 of its speed.
describe('swimming', () => {
    const afloat = (x = 300, y = 300): MonkeyBody => {
        const monkey = standing();
        Body.setPosition(monkey.body, { x, y });
        return monkey;
    };

    it('heads for the goal in x and y at 0.6 of its speed, in the air or not', () => {
        const monkey = afloat();
        monkey.goTo(340, 5, 330);

        monkey.beforeStep(false, true);

        expect(monkey.body.velocity.x).toBeCloseTo(2.4);
        expect(monkey.body.velocity.y).toBeCloseTo(1.8);

        const grounded = standing();
        grounded.goTo(500, 5, 665);
        grounded.beforeStep(false, true);
        expect(grounded.body.velocity.x).toBeCloseTo(3);
        expect(grounded.body.velocity.y).toBeCloseTo(0);
    });

    it('swims at his own height for a goal with no y', () => {
        const monkey = afloat();
        Body.setVelocity(monkey.body, { x: 0, y: -2 });
        monkey.goTo(100, 5);

        monkey.beforeStep(false, true);

        expect(monkey.body.velocity.x).toBeCloseTo(-3);
        expect(monkey.body.velocity.y).toBeCloseTo(0);
    });

    it('goes up for a goal above him', () => {
        const monkey = afloat();
        monkey.goTo(300, 5, 100);

        monkey.beforeStep(false, true);

        expect(monkey.body.velocity.x).toBeCloseTo(0);
        expect(monkey.body.velocity.y).toBeCloseTo(-3);
    });

    it('ignores the goal’s y under gravity, and walks as before', () => {
        const monkey = standing();
        monkey.goTo(500, 3, 100);

        monkey.beforeStep(false, false);

        expect(monkey.body.velocity.x).toBe(3);
        expect(monkey.body.velocity.y).toBe(0);
    });

    it('does not swim while the visitor holds him', () => {
        const monkey = afloat();
        monkey.goTo(500, 5, 100);

        monkey.beforeStep(true, true);

        expect(monkey.body.velocity.x).toBe(0);
    });

    it('arrives within 10 px of the point, and stops dead', () => {
        const near = afloat();
        near.goTo(306, 5, 308);
        Body.setVelocity(near.body, { x: 2, y: -1 });
        near.beforeStep(false, true);

        expect(near.destination).toBeUndefined();
        expect(near.body.velocity.x).toBe(0);
        expect(near.body.velocity.y).toBe(0);

        const far = afloat();
        far.goTo(307, 5, 308);
        far.beforeStep(false, true);
        expect(far.destination).toBe(307);

        const above = afloat();
        above.goTo(300, 5, 289.5);
        above.beforeStep(false, true);
        expect(above.destination).toBe(300);

        const without = afloat();
        without.goTo(305, 5);
        Body.setPosition(without.body, { x: 300, y: 50 });
        without.beforeStep(false, true);
        expect(without.destination).toBeUndefined();
    });

    it('arrives within 10 px of a point to his left and below him too', () => {
        const monkey = afloat();
        monkey.goTo(294, 5, 306);

        monkey.beforeStep(false, true);

        expect(monkey.destination).toBeUndefined();
    });

    it('keeps his heading while he swims straight up or down, so his legs go on', () => {
        const monkey = afloat();
        monkey.goTo(200, 5, 100);
        expect(monkey.heading).toBe(-1);

        Body.setPosition(monkey.body, { x: 195, y: 250 });
        monkey.beforeStep(false, true);
        expect(monkey.heading).toBe(-1);
        Body.setPosition(monkey.body, { x: 205, y: 250 });
        monkey.beforeStep(false, true);
        expect(monkey.heading).toBe(-1);

        const right = afloat();
        right.goTo(400, 5, 100);
        Body.setPosition(right.body, { x: 405, y: 250 });
        right.beforeStep(false, true);
        expect(right.heading).toBe(1);
        Body.setPosition(right.body, { x: 395, y: 250 });
        right.beforeStep(false, true);
        expect(right.heading).toBe(1);
    });

    it('turns round once the goal is more than 10 px across', () => {
        const left = afloat();
        left.goTo(400, 5, 100);
        Body.setPosition(left.body, { x: 410, y: 250 });
        left.beforeStep(false, true);
        expect(left.heading).toBe(1);
        Body.setPosition(left.body, { x: 410.5, y: 250 });
        left.beforeStep(false, true);
        expect(left.heading).toBe(-1);

        const right = afloat();
        right.goTo(100, 5, 100);
        Body.setPosition(right.body, { x: 90, y: 250 });
        right.beforeStep(false, true);
        expect(right.heading).toBe(-1);
        Body.setPosition(right.body, { x: 89.5, y: 250 });
        right.beforeStep(false, true);
        expect(right.heading).toBe(1);
    });

    // A step with no progress, since the body is not moved.
    const stuck = (monkey: MonkeyBody, steps: number): void => {
        for (let i = 0; i < steps; i++) {
            monkey.beforeStep(false, true);
        }
    };

    it('is blocked after three stretches of 23 steps that got him nowhere, with no hop', () => {
        const monkey = afloat();
        monkey.goTo(500, 5, 100);

        stuck(monkey, 22);
        expect(monkey.blocked).toBe(false);
        stuck(monkey, 1);
        expect(monkey.body.velocity.y).toBeLessThan(0);
        expect(monkey.body.velocity.y).toBeGreaterThan(-3);
        stuck(monkey, 22);
        expect(monkey.blocked).toBe(false);
        stuck(monkey, 1);
        stuck(monkey, 22);
        expect(monkey.blocked).toBe(false);
        stuck(monkey, 1);
        expect(monkey.blocked).toBe(true);
    });

    it('counts getting 0.5 px nearer as progress, less as none', () => {
        const small = afloat();
        small.goTo(500, 5, 300);
        stuck(small, 22);
        Body.setPosition(small.body, { x: 300.49, y: 300 });
        stuck(small, 1);
        stuck(small, 46);
        expect(small.blocked).toBe(true);

        const half = afloat();
        half.goTo(500, 5, 300);
        stuck(half, 22);
        Body.setPosition(half.body, { x: 300.5, y: 300 });
        stuck(half, 22 * 3);
        expect(half.blocked).toBe(false);
        stuck(half, 3);
        expect(half.blocked).toBe(false);
        stuck(half, 1);
        expect(half.blocked).toBe(true);
    });

    it('counts nearness in y too, and only a new nearest as progress', () => {
        const monkey = afloat();
        monkey.goTo(300, 5, 100);
        Body.setPosition(monkey.body, { x: 300, y: 290 });
        stuck(monkey, 1);
        stuck(monkey, 22);
        Body.setPosition(monkey.body, { x: 300, y: 295 });
        stuck(monkey, 47);
        expect(monkey.blocked).toBe(true);
    });
});

describe('gravity changing on the way', () => {
    it('lets him fall and walk on when it comes back', () => {
        const monkey = standing();
        monkey.goTo(500, 3, 100);
        Body.setPosition(monkey.body, { x: 300, y: 300 });
        for (let i = 0; i < 40; i++) {
            monkey.beforeStep(false, true);
        }

        land(monkey);
        monkey.beforeStep(false, false);
        expect(monkey.body.velocity.x).toBe(3);
        expect(monkey.body.velocity.y).toBe(0);
        expect(monkey.blocked).toBe(false);
    });

    it('goes on with the count of steps that got him nowhere, whichever way he goes', () => {
        const monkey = standing();
        monkey.goTo(500, 3, 100);
        for (let i = 0; i < 68; i++) {
            // A hop that gets nowhere: he is back on the spot, still.
            Body.setVelocity(monkey.body, { x: 0, y: 0 });
            monkey.beforeStep(false, false);
        }
        expect(monkey.blocked).toBe(false);

        Body.setVelocity(monkey.body, { x: 0, y: 0 });
        monkey.beforeStep(false, true);

        expect(monkey.blocked).toBe(true);
    });

    it('starts him swimming from the floor when it goes', () => {
        const monkey = standing();
        monkey.goTo(500, 3, 100);
        monkey.beforeStep(false, false);
        expect(monkey.body.velocity.y).toBe(0);

        monkey.beforeStep(false, true);

        expect(monkey.body.velocity.y).toBeLessThan(0);
    });
});

describe('being flung while he swims', () => {
    const swimming = (): MonkeyBody => {
        const monkey = standing();
        Body.setPosition(monkey.body, { x: 300, y: 300 });
        monkey.goTo(600, 5, 300);
        return monkey;
    };

    it('a blast or a throw carries him away in zero gravity, then he swims on', () => {
        const monkey = swimming();
        Body.setVelocity(monkey.body, { x: 0, y: -12 });

        monkey.beforeStep(false, true);
        expect(monkey.body.velocity.y).toBe(-12);
        expect(monkey.body.velocity.x).toBe(0);

        // Air friction has slowed him to his walking speed: he swims again.
        Body.setVelocity(monkey.body, { x: 0, y: -5 });
        monkey.beforeStep(false, true);
        expect(monkey.body.velocity.x).toBeCloseTo(3);
        expect(monkey.body.velocity.y).toBeCloseTo(0);
    });

    it('is carried while faster than his walking speed, and swims at exactly that', () => {
        const fast = swimming();
        Body.setVelocity(fast.body, { x: 0, y: -5.5 });
        fast.beforeStep(false, true);
        expect(fast.body.velocity.y).toBeCloseTo(-5.5);

        const edge = swimming();
        Body.setVelocity(edge.body, { x: 0, y: -5 });
        edge.beforeStep(false, true);
        expect(edge.body.velocity.x).toBeCloseTo(3);
    });

    it('is not blocked, nor arrived, while he is carried, and counts again after', () => {
        const monkey = swimming();
        for (let i = 0; i < 60; i++) {
            monkey.beforeStep(false, true);
        }
        Body.setVelocity(monkey.body, { x: 0, y: -12 });
        for (let i = 0; i < 100; i++) {
            monkey.beforeStep(false, true);
        }
        expect(monkey.blocked).toBe(false);

        // Pushed 150 px away: the way back is no failure to get nearer than before.
        Body.setPosition(monkey.body, { x: 150, y: 300 });
        Body.setVelocity(monkey.body, { x: 0, y: 0 });
        for (let i = 0; i < 60; i++) {
            monkey.beforeStep(false, true);
        }
        expect(monkey.blocked).toBe(false);
        for (let i = 0; i < 12; i++) {
            monkey.beforeStep(false, true);
        }
        expect(monkey.blocked).toBe(true);
    });

    it('does not stop dead at the goal while he flies through it', () => {
        const monkey = swimming();
        Body.setPosition(monkey.body, { x: 600, y: 300 });
        Body.setVelocity(monkey.body, { x: 0, y: -12 });

        monkey.beforeStep(false, true);

        expect(monkey.destination).toBe(600);
        expect(monkey.body.velocity.y).toBe(-12);
    });
});

// Super-monkey: he goes for a point in the air, whatever the gravity.
describe('flying', () => {
    const at = (monkey: MonkeyBody, x: number, y: number): void => {
        Body.setPosition(monkey.body, { x, y });
    };
    const mask = (monkey: MonkeyBody): number =>
        monkey.body.collisionFilter.mask ?? 0;

    it('takes off straight at the point at 5 px per step, 0.04 faster at each step', () => {
        const monkey = standing();
        // 300 across and 400 up from his centre: a slope of 3, 4 and 5.
        monkey.fly({ x: 600, y: 265 });

        monkey.beforeStep(false);
        expect(monkey.body.velocity.x).toBeCloseTo(3);
        expect(monkey.body.velocity.y).toBeCloseTo(-4);
        monkey.beforeStep(false);
        expect(monkey.speed).toBeCloseTo(5.04);
        monkey.beforeStep(false);
        expect(monkey.speed).toBeCloseTo(5.08);
    });

    it('turns to the point wherever it moves, keeping the speed he has gained', () => {
        const monkey = standing();
        monkey.fly({ x: 600, y: 665 });
        monkey.beforeStep(false);

        monkey.fly({ x: 300, y: 100 });
        monkey.beforeStep(false);

        expect(monkey.body.velocity.x).toBeCloseTo(0);
        expect(monkey.body.velocity.y).toBeCloseTo(-5.04);
    });

    it('never goes past the point, and stays on it', () => {
        const monkey = standing();
        at(monkey, 300, 300);
        monkey.fly({ x: 302, y: 300 });
        monkey.beforeStep(false);
        expect(monkey.body.velocity.x).toBeCloseTo(2);

        at(monkey, 302, 300);
        monkey.beforeStep(false);
        expect(monkey.speed).toBe(0);
    });

    it('aims no lower than where he stands, for a point on the floor', () => {
        const monkey = standing();
        at(monkey, 300, 663);
        monkey.fly({ x: 300, y: 698 });

        monkey.beforeStep(false);

        expect(monkey.body.velocity.y).toBeCloseTo(2);
    });

    it('flies until told to stop, and then stops dead', () => {
        const monkey = standing();
        expect(monkey.flying).toBe(false);
        monkey.fly({ x: 600, y: 265 });
        monkey.beforeStep(false);
        expect(monkey.flying).toBe(true);

        monkey.halt();

        expect(monkey.flying).toBe(false);
        expect(monkey.body.velocity).toEqual({ x: 0, y: 0 });
    });

    it('stops flying, and leaping, when something throws him, at the speed it gave', () => {
        const monkey = standing();
        monkey.fly({ x: 600, y: 265 });
        monkey.beforeStep(false);

        monkey.struck();
        Body.setVelocity(monkey.body, { x: 9, y: -9 });
        monkey.beforeStep(false);

        expect(monkey.flying).toBe(false);
        expect(monkey.leaping).toBe(false);
        expect(monkey.body.velocity.x).toBeCloseTo(9);
    });

    it('starts again at 5 px per step the next time', () => {
        const monkey = standing();
        monkey.fly({ x: 600, y: 665 });
        monkey.beforeStep(false);
        monkey.beforeStep(false);
        monkey.halt();

        monkey.fly({ x: 600, y: 665 });
        monkey.beforeStep(false);

        expect(monkey.speed).toBeCloseTo(5);
    });

    it('leaves where he was walking to, and any tumble', () => {
        const monkey = standing();
        monkey.goTo(100, 3);
        lift(monkey, -12);
        monkey.afterStep(false);
        expect(monkey.tumbling).toBe(true);

        monkey.fly({ x: 600, y: 265 });

        expect(monkey.destination).toBeUndefined();
        expect(monkey.tumbling).toBe(false);
    });

    it('is a leap, even begun on his feet: the drop after it is no tumble', () => {
        const monkey = standing();
        monkey.fly({ x: 600, y: 665 });
        monkey.beforeStep(false);
        monkey.afterStep(false);
        monkey.beforeStep(false);
        expect(monkey.leaping).toBe(true);

        monkey.halt();
        lift(monkey, 14);
        monkey.afterStep(false);

        expect(monkey.tumbling).toBe(false);
    });

    it('faces the way he goes, and keeps facing it straight up', () => {
        const monkey = standing();
        monkey.fly({ x: 100, y: 265 });
        monkey.beforeStep(false);
        expect(monkey.heading).toBe(-1);

        monkey.fly({ x: 305, y: 265 });
        monkey.beforeStep(false);
        expect(monkey.heading).toBe(-1);

        monkey.fly({ x: 600, y: 265 });
        monkey.beforeStep(false);
        expect(monkey.heading).toBe(1);
        monkey.halt();
        expect(monkey.heading).toBe(0);
    });

    // How he leans once turned: the art flies level, the way he faces.
    const lean = (x: number, y: number): number => {
        const monkey = standing();
        at(monkey, 300, 300);
        for (let i = 0; i < 60; i++) {
            monkey.fly({ x: 300 + x, y: 300 + y });
            monkey.beforeStep(false);
        }
        return monkey.angle;
    };

    it('leans up to climb and down to dive, mirrored when he faces left', () => {
        const eighth = Math.PI / 4;
        expect(lean(200, 0)).toBeCloseTo(0);
        expect(lean(200, -200)).toBeCloseTo(-eighth);
        expect(lean(200, 200)).toBeCloseTo(eighth);
        expect(lean(-200, -200)).toBeCloseTo(eighth);
        expect(lean(-200, 200)).toBeCloseTo(-eighth);
    });

    it('turns to that lean by a fifth of the way at each step, with no spin of its own', () => {
        const monkey = standing();
        at(monkey, 300, 300);
        Body.setAngularVelocity(monkey.body, 0.3);
        monkey.fly({ x: 500, y: 100 });

        monkey.beforeStep(false);

        expect(monkey.angle).toBeCloseTo((-Math.PI / 4) * 0.2);
        expect(monkey.angularSpeed).toBeCloseTo(0);
    });

    it('collides with the ground only, zero gravity or not', () => {
        const monkey = standing();
        monkey.fly({ x: 600, y: 265 });
        expect(mask(monkey)).toBe(1);

        monkey.closeIn(true, true);
        expect(mask(monkey)).toBe(1);
    });

    it('collides with the page again once on the floor and clear of every piece, the pinned ones too', () => {
        const monkey = standing();
        monkey.fly({ x: 600, y: 265 });
        monkey.halt();
        monkey.passThrough(false);
        const asked: boolean[] = [];

        monkey.rejoin((pinned) => {
            asked.push(pinned);
            return true;
        });
        expect(asked).toEqual([true]);
        expect(mask(monkey)).toBe(1);

        monkey.rejoin(() => false);
        expect(monkey.body.collisionFilter).toEqual(
            standing().body.collisionFilter,
        );

        // A carry after it passes the loose pieces only, as before.
        monkey.passThrough(true);
        expect(mask(monkey)).toBe(1 | 4 | 32);
    });

    it('stays in front of the page while he drops, but not in zero gravity, where he never lands', () => {
        const monkey = standing();
        at(monkey, 300, 300);
        monkey.fly({ x: 600, y: 265 });
        monkey.halt();
        monkey.passThrough(false);

        monkey.rejoin(() => false);
        expect(mask(monkey)).toBe(1);

        monkey.closeIn(true, true);
        monkey.rejoin(() => false);
        expect(mask(monkey)).toBe(1 | 2 | 4 | 8 | 32);
    });
});
