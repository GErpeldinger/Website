import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import { LOW } from '../../../../assets/game/physics/rules';
import { put, solid } from './world_fixture';

// The body is stepped by hand: each test sets what the engine would have left in it, so that
// every threshold is tried on both sides, with no physics in between. The floor is at 700, and
// he stands on it at 300.
const FLOOR = 700;

const standing = (): MonkeyBody => new MonkeyBody(300, FLOOR);

// Somewhere in the air, moving as `velocity` says.
const lift = (monkey: MonkeyBody, vy: number, vx = 0): void => {
    put(monkey, { x: monkey.position.x, y: 300 }, { x: vx, y: vy });
};

const land = (monkey: MonkeyBody): void => {
    put(monkey, { x: monkey.position.x, y: 665 });
};

// Moves him, at the speed he has.
const at = (monkey: MonkeyBody, x: number, y = 665): void => {
    Body.setPosition(monkey.body, { x, y });
};

const mask = (monkey: MonkeyBody): number =>
    monkey.body.collisionFilter.mask ?? 0;

const walkingTo = (x: number, speed = 3): MonkeyBody => {
    const monkey = standing();
    monkey.goTo(x, speed);
    return monkey;
};

// Leaving his feet at `vy`.
const launched = (vy: number): MonkeyBody => {
    const monkey = standing();
    monkey.launch(0, vy);
    return monkey;
};

// Steps of the engine that leave the body where it is, unless the test moves it.
const step = (monkey: MonkeyBody, steps = 1): void => {
    for (let i = 0; i < steps; i++) {
        monkey.beforeStep(false);
    }
};

const swim = (monkey: MonkeyBody, steps = 1): void => {
    for (let i = 0; i < steps; i++) {
        monkey.beforeStep(false, true);
    }
};

// How many steps it takes until `done`.
const stepsUntil = (take: () => void, done: () => boolean): number => {
    for (let steps = 1; steps <= 100; steps++) {
        take();
        if (done()) {
            return steps;
        }
    }
    return Infinity;
};

const swimsToBlocked = (monkey: MonkeyBody): number =>
    stepsUntil(
        () => {
            swim(monkey);
        },
        () => monkey.blocked,
    );

describe('what the body says of itself', () => {
    it('is the body’s centre, a copy that does not move him', () => {
        const monkey = standing();
        const at = monkey.position;

        expect(at.x).toBeCloseTo(300);
        expect(at.y).toBeCloseTo(665);
        at.x = 0;
        expect(monkey.position.x).toBeCloseTo(300);
    });

    it('turns as the body does', () => {
        const monkey = standing();
        Body.setAngle(monkey.body, 0.3);

        expect(monkey.angle).toBeCloseTo(0.3);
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
        at(monkey, 300, 659);
        expect(monkey.grounded).toBe(true);
        at(monkey, 300, 658.9);
        expect(monkey.grounded).toBe(false);
        at(monkey, 300, 600);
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

        at(monkey, 300, 657);
        expect(monkey.onFloor).toBe(true);
        at(monkey, 300, 656.9);
        expect(monkey.onFloor).toBe(false);
    });
});

describe('leaping', () => {
    it('throws him at the speed asked, forgetting where he was walking to', () => {
        const monkey = walkingTo(600);

        monkey.launch(4, -10);

        expect(monkey.body.velocity).toEqual({ x: 4, y: -10 });
        expect(monkey.destination).toBeUndefined();
        expect(monkey.leaping).toBe(true);
    });

    it('is not a tumble, however fast he goes up', () => {
        const monkey = launched(-14);
        lift(monkey, -14);

        monkey.afterStep(false);

        expect(monkey.tumbling).toBe(false);
    });

    it('lasts until he is on his feet again', () => {
        const monkey = launched(-10);
        lift(monkey, -3);
        monkey.afterStep(false);
        expect(monkey.leaping).toBe(true);

        land(monkey);
        monkey.afterStep(false);

        expect(monkey.leaping).toBe(false);
    });

    it('ends in the hand', () => {
        const monkey = launched(-10);

        monkey.afterStep(true);

        expect(monkey.leaping).toBe(false);
    });

    it('ends when something else throws him', () => {
        const monkey = launched(-10);

        monkey.struck();

        expect(monkey.leaping).toBe(false);
        expect(monkey.aloft).toBe(false);
        lift(monkey, -12);
        monkey.afterStep(false);
        expect(monkey.tumbling).toBe(true);
    });

    it('does not keep him from tumbling when he is thrown after landing', () => {
        const monkey = launched(-10);
        land(monkey);
        monkey.afterStep(false);

        lift(monkey, -12);
        monkey.afterStep(false);

        expect(monkey.tumbling).toBe(true);
    });
});

describe('walking', () => {
    it('sets his speed towards the goal, keeping what he falls at', () => {
        const right = walkingTo(500);
        Body.setVelocity(right.body, { x: 0, y: 0.5 });
        step(right);

        expect(right.body.velocity.x).toBe(3);
        expect(right.body.velocity.y).toBe(0.5);
        expect(right.heading).toBe(1);
        expect(right.destination).toBe(500);

        const left = walkingTo(100, 6.5);
        step(left);

        expect(left.body.velocity.x).toBe(-6.5);
        expect(left.heading).toBe(-1);
    });

    it('does nothing without a goal', () => {
        const monkey = standing();
        Body.setVelocity(monkey.body, { x: 1, y: 0 });

        step(monkey);

        expect(monkey.body.velocity.x).toBe(1);
    });

    it('does not walk while the visitor holds him, nor in the air', () => {
        const held = walkingTo(500);
        Body.setAngle(held.body, 0.5);
        held.beforeStep(true);

        expect(held.body.velocity.x).toBe(0);
        expect(held.body.angle).toBeCloseTo(0.5);

        const flying = walkingTo(500);
        lift(flying, 5);
        step(flying);

        expect(flying.body.velocity.x).toBe(0);
    });

    it('stops where he arrives, and keeps falling if he was', () => {
        const monkey = walkingTo(310);
        Body.setVelocity(monkey.body, { x: 2, y: 0.5 });

        step(monkey);

        expect(monkey.destination).toBeUndefined();
        expect(monkey.heading).toBe(0);
        expect(monkey.body.velocity.x).toBe(0);
        expect(monkey.body.velocity.y).toBe(0.5);
    });

    it.each([
        { goal: 310, speed: 0 },
        { goal: 290, speed: 0 },
        { goal: 310.5, speed: 3 },
        { goal: 289.5, speed: -3 },
    ])(
        'arrives within 10 px of the goal: from 300 to $goal he goes at $speed',
        ({ goal, speed }) => {
            const monkey = walkingTo(goal);

            step(monkey);

            expect(monkey.destination).toBe(speed === 0 ? undefined : goal);
            expect(monkey.body.velocity.x).toBeCloseTo(speed);
        },
    );

    it('heads left for a goal on the spot he stands on, which he is already at', () => {
        const monkey = standing();

        monkey.goTo(300, 3);

        expect(monkey.heading).toBe(-1);
    });

    it('heads the way of the goal, not the way he last went', () => {
        const monkey = walkingTo(500);
        expect(monkey.heading).toBe(1);

        monkey.goTo(100, 3);
        expect(monkey.heading).toBe(-1);
    });

    it('stops where he is when halted, whatever he was doing', () => {
        const monkey = walkingTo(500);
        step(monkey);
        Body.setVelocity(monkey.body, { x: 3, y: 0.5 });

        monkey.halt();

        expect(monkey.destination).toBeUndefined();
        expect(monkey.heading).toBe(0);
        expect(monkey.body.velocity.x).toBe(0);
        expect(monkey.body.velocity.y).toBe(0.5);
    });
});

describe('the walls closing on him', () => {
    const sideMask = (monkey: MonkeyBody): number => mask(monkey) & 2;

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
        expect(mask(monkey)).toBe(1 | 2 | 32);

        monkey.passThrough(false);
        expect(mask(monkey)).toBe(1 | 2 | 32);
        monkey.rejoin(() => false);
        expect(mask(monkey)).toBe(1 | 2 | 4 | 8 | 32);

        monkey.closeIn(false, true);
        expect(mask(monkey)).toBe(1 | 4 | 8 | 32);
    });
});

describe('being put somewhere', () => {
    it('stands him upright and still at the point, with nothing left to walk to', () => {
        const monkey = walkingTo(500);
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

// Fallen into a heap on the floor, he can hang from pieces at his sides, with nothing under his feet:
// still for 23 steps in a row under gravity, he can only be held up by something.
describe('being wedged just off the ground', () => {
    // His soles 7.5 px over it.
    const Y = 657.5;
    const hanging = (steps: number): MonkeyBody => {
        const monkey = standing();
        put(monkey, { x: 300, y: Y });
        step(monkey, steps);
        return monkey;
    };

    it('is being on his feet, once he has not moved for 23 steps', () => {
        expect(hanging(22).grounded).toBe(false);
        expect(hanging(23).grounded).toBe(true);
        expect(hanging(60).aloft).toBe(false);
    });

    it('lets him walk and hop', () => {
        const monkey = hanging(23);
        monkey.goTo(500, 3);

        step(monkey, 23);
        expect(monkey.body.velocity).toEqual({ x: 3, y: -9 });
    });

    it.each([
        ['is over once he moves more than 4 px', 305, Y - 4.1, false],
        ['goes on while he moves less', 304, Y - 3.9, true],
    ])('%s, whichever way', (_what, x, y, wedged) => {
        for (const at of [
            { x, y: Y },
            { x: 300, y },
        ]) {
            const monkey = hanging(23);
            Body.setPosition(monkey.body, at);
            step(monkey);
            expect(monkey.grounded).toBe(wedged);
        }
    });

    it('is not floating still where nothing weighs, nor hanging from the visitor’s hand', () => {
        const floating = hanging(23);
        swim(floating);
        expect(floating.grounded).toBe(false);
        step(floating, 22);
        expect(floating.grounded).toBe(false);

        const held = hanging(23);
        held.beforeStep(true);
        expect(held.grounded).toBe(false);
    });

    it('is not falling fast past the same spot', () => {
        const monkey = hanging(23);
        Body.setVelocity(monkey.body, { x: 0, y: 5 });

        expect(monkey.grounded).toBe(false);
    });
});

// Off the floor, where the page holds him and he can't go on, the world lets him fall in front of it.
describe('being jammed', () => {
    // Off the floor, on something, with somewhere to go.
    const perched = (x: number): MonkeyBody => {
        const monkey = standing();
        lift(monkey, 0);
        monkey.support(true);
        monkey.goTo(x, 3);
        return monkey;
    };
    // Off the floor with nothing under him, going at `speed`.
    const wedged = (speed = 0): MonkeyBody => {
        const monkey = standing();
        lift(monkey, speed);
        return monkey;
    };

    it('is on the 22nd step with nothing under him, nearly still', () => {
        const monkey = wedged(1.9);
        step(monkey, 21);
        expect(monkey.jammed).toBe(false);

        expect(solid(monkey)).toBe(true);
        step(monkey);
        expect(monkey.jammed).toBe(true);
        expect(monkey.aloft).toBe(false);
    });

    it('takes him through the loose pieces, until he is clear of them', () => {
        const monkey = wedged();
        step(monkey, 22);
        expect(solid(monkey)).toBe(false);

        monkey.afterStep(false);
        monkey.rejoin(() => true);
        expect(solid(monkey)).toBe(false);
        monkey.rejoin(() => false);
        expect(solid(monkey)).toBe(true);
    });

    it('is not where something bears him, however long, and counts afresh from there', () => {
        const monkey = wedged();
        step(monkey, 21);
        monkey.support(true);
        step(monkey, 60);
        expect(monkey.jammed).toBe(false);

        monkey.support(false);
        step(monkey, 21);
        expect(monkey.jammed).toBe(false);
    });

    it('is not on the floor', () => {
        const monkey = standing();
        step(monkey, 60);
        expect(monkey.jammed).toBe(false);
    });

    it('is not while he falls, or goes up', () => {
        for (const speed of [2, -2]) {
            const monkey = wedged(speed);
            step(monkey, 60);
            expect(monkey.jammed).toBe(false);
        }
    });

    it('is not a matter of the hand, nor of zero gravity', () => {
        const monkey = wedged();
        for (let i = 0; i < 60; i++) {
            monkey.beforeStep(true);
        }
        expect(monkey.jammed).toBe(false);
        swim(monkey, 60);
        expect(monkey.jammed).toBe(false);
    });

    it('is after three hops up there that got him nowhere, and he goes on trying', () => {
        const monkey = perched(500);
        step(monkey, 23);
        expect(monkey.body.velocity).toEqual({ x: 3, y: -9 });
        lift(monkey, 0);
        step(monkey, 23);
        lift(monkey, 0);
        step(monkey, 22);
        expect(monkey.jammed).toBe(false);

        step(monkey);

        expect(monkey.jammed).toBe(true);
        expect(solid(monkey)).toBe(false);
        expect(monkey.body.velocity).toEqual({ x: 3, y: 0 });
        expect(monkey.blocked).toBe(false);
        expect(monkey.destination).toBe(500);
        step(monkey);
        expect(monkey.jammed).toBe(false);
    });

    it.each([
        ['blocks him up to 20 px over the floor', 645, true, false],
        ['and not higher', 644.9, false, true],
    ])('%s', (_what, y, blocked, jammed) => {
        const monkey = perched(500);
        for (let hop = 0; hop < 3; hop++) {
            put(monkey, { x: 300, y });
            step(monkey, 23);
        }
        expect(monkey.blocked).toBe(blocked);
        expect(monkey.jammed).toBe(jammed);
        expect(monkey.isUp).toBe(jammed);
    });

    it.each([
        ['falls straight over the spot, at his own pace', 310, 3, 0],
        ['on both sides of it', 290, -3, 0],
        ['and not before', 289, 3, 3],
        ['nor when something throws him past it', 300, 4, 4],
    ])('%s', (_what, x, vx, kept) => {
        const monkey = perched(500);
        monkey.support(false);
        monkey.goTo(300, 3);
        put(monkey, { x, y: 300 }, { x: vx, y: 6 });
        step(monkey);
        expect(monkey.body.velocity).toEqual({ x: kept, y: 6 });
        expect(monkey.destination).toBe(300);
    });

    it('stops up there over the spot he goes to, where he only arrives on the floor', () => {
        const monkey = perched(308);
        step(monkey, 60);
        expect(monkey.destination).toBe(308);
        expect(monkey.body.velocity).toEqual({ x: 0, y: 0 });
        expect(monkey.jammed).toBe(false);

        land(monkey);
        step(monkey);
        expect(monkey.destination).toBeUndefined();
    });
});

describe('stepping down', () => {
    it('is through the loose pieces, until he has left what he stood on and is clear of them', () => {
        const monkey = standing();
        Body.setPosition(monkey.body, { x: 300, y: 565 });
        monkey.support(true);
        monkey.stepDown();
        expect(mask(monkey)).toBe(1 | 4 | 32);
        monkey.afterStep(false);
        monkey.rejoin(() => false);
        expect(solid(monkey)).toBe(false);

        monkey.support(false);
        monkey.afterStep(false);
        monkey.rejoin(() => true);
        expect(solid(monkey)).toBe(false);
        monkey.rejoin(() => false);
        expect(solid(monkey)).toBe(true);
    });

    // On something 100 px up, then so much lower.
    const stepped = (down: number): MonkeyBody => {
        const monkey = standing();
        Body.setPosition(monkey.body, { x: 300, y: 565 });
        monkey.support(true);
        monkey.stepDown();
        Body.setPosition(monkey.body, { x: 300, y: 565 + down });
        return monkey;
    };

    it('is in front of the page until he is more than a step lower', () => {
        for (const down of [0, 20, 20.1]) {
            const monkey = stepped(down);
            expect(monkey.leaving).toBe(down <= 20);
            expect(monkey.aloft).toBe(down <= 20);
        }
    });

    it('is over once he stands lower, or the visitor has him', () => {
        const back = (monkey: MonkeyBody, held: boolean): boolean => {
            monkey.afterStep(held);
            Body.setPosition(monkey.body, { x: 300, y: 565 });
            return monkey.leaving;
        };
        expect(back(stepped(0), false)).toBe(true);
        expect(back(stepped(20), false)).toBe(true);
        expect(back(stepped(21), false)).toBe(false);
        expect(back(stepped(0), true)).toBe(false);
        const falling = stepped(21);
        falling.support(false);
        expect(back(falling, false)).toBe(true);
    });

    it('is over too when a blast, zero gravity or a flight takes him from there', () => {
        const struck = stepped(0);
        struck.struck();
        expect(struck.leaving).toBe(false);

        const floating = stepped(0);
        floating.closeIn(true, true);
        floating.afterStep(false);
        expect(floating.leaving).toBe(false);

        const flying = stepped(0);
        flying.fly({ x: 500, y: 100 });
        flying.support(false);
        flying.afterStep(false);
        expect(flying.leaving).toBe(false);
    });

    it('is for one who stands up there: not on the floor, nor in the air', () => {
        const onFloor = standing();
        onFloor.stepDown();
        expect(onFloor.leaving).toBe(false);
        expect(solid(onFloor)).toBe(true);

        const falling = standing();
        Body.setPosition(falling.body, { x: 300, y: 565 });
        falling.stepDown();
        expect(falling.leaving).toBe(false);
        expect(solid(falling)).toBe(true);
    });

    it('takes him off his feet at once, however long he stood there', () => {
        const monkey = standing();
        Body.setPosition(monkey.body, { x: 300, y: 565 });
        monkey.support(true);
        step(monkey, 60);
        monkey.stepDown();
        monkey.support(false);
        step(monkey);
        expect(monkey.grounded).toBe(false);
    });

    it('is over once a loose piece catches him, however little lower', () => {
        const monkey = stepped(0);
        monkey.support(true);
        monkey.afterStep(false);
        expect(monkey.leaving).toBe(true);
        monkey.support(false);
        monkey.afterStep(false);
        expect(monkey.leaving).toBe(true);
        monkey.support(true);
        monkey.afterStep(false);
        expect(monkey.leaving).toBe(false);
    });

    it('gives the loose pieces back to him once his hands hold an edge', () => {
        const monkey = stepped(0);
        monkey.hang(true);
        monkey.rejoin(() => false);
        expect(solid(monkey)).toBe(true);
    });

    it('changes nothing for one who passes through them', () => {
        const monkey = standing();
        Body.setPosition(monkey.body, { x: 300, y: 565 });
        monkey.support(true);
        monkey.passThrough(true);
        monkey.stepDown();
        monkey.support(false);
        monkey.afterStep(false);
        monkey.rejoin(() => false);
        expect(solid(monkey)).toBe(false);
    });
});

describe('being stuck', () => {
    // Each hop comes at the 23rd step, and leaves him where he was.
    const hopInVain = (monkey: MonkeyBody, hops: number): void => {
        for (let hop = 0; hop < hops; hop++) {
            step(monkey, 23);
            land(monkey);
        }
    };

    const stepsToHop = (monkey: MonkeyBody): number =>
        stepsUntil(
            () => {
                step(monkey);
            },
            () => monkey.body.velocity.y === -9,
        );

    it('hops on the 23rd step that got him nowhere, still going on', () => {
        const monkey = walkingTo(500);

        expect(stepsToHop(monkey)).toBe(23);
        expect(monkey.body.velocity.x).toBe(3);
    });

    it('hops towards the goal on the left too', () => {
        const monkey = walkingTo(100);

        expect(stepsToHop(monkey)).toBe(23);
        expect(monkey.body.velocity.x).toBe(-3);
    });

    it('counts the next hop from zero again', () => {
        const monkey = walkingTo(500);
        hopInVain(monkey, 1);

        expect(stepsToHop(monkey)).toBe(23);
    });

    it('is blocked after three hops in a row, and not before', () => {
        const monkey = walkingTo(500);

        hopInVain(monkey, 2);
        expect(monkey.blocked).toBe(false);
        hopInVain(monkey, 1);

        expect(monkey.blocked).toBe(true);
    });

    // From 300, on his way to `goal`: the steps to his hop when the 23rd finds him at `x`.
    it.each([
        ['a smaller step than half a pixel is none', 500, 300.49, 1],
        ['half a pixel is some, and starts the count again', 500, 300.5, 24],
        ['a step back is none', 500, 299, 1],
        ['nor is one away from a goal on the left', 100, 301, 1],
        ['one towards a goal on the left is some', 100, 299.5, 24],
    ])('counts his progress: %s', (_what, goal, x, steps) => {
        const monkey = walkingTo(goal);
        step(monkey, 22);

        at(monkey, x);

        expect(stepsToHop(monkey)).toBe(steps);
    });

    it('counts only getting further than before as progress, so being pushed back and forth is none', () => {
        const monkey = walkingTo(500);
        at(monkey, 310);
        step(monkey);

        for (let i = 0; i < 11; i++) {
            at(monkey, 306);
            step(monkey);
            at(monkey, 310);
            step(monkey);
        }
        expect(monkey.body.velocity.y).toBe(0);
        at(monkey, 306);
        step(monkey);

        expect(monkey.body.velocity.y).toBe(-9);
    });

    it('starts again from where he is when pushed past the goal, which turns him round', () => {
        const monkey = walkingTo(500);
        step(monkey, 22);

        at(monkey, 520);
        step(monkey);
        expect(monkey.body.velocity.x).toBe(-3);
        expect(stepsToHop(monkey)).toBe(23);
    });

    it('forgets the hops that got him nowhere once he moves', () => {
        const monkey = walkingTo(500);
        hopInVain(monkey, 2);
        at(monkey, 310);
        step(monkey);
        hopInVain(monkey, 2);

        expect(monkey.blocked).toBe(false);
    });

    it('starts over when given a new goal', () => {
        const monkey = walkingTo(500);
        hopInVain(monkey, 2);
        step(monkey, 10);

        monkey.goTo(500, 3);

        expect(stepsToHop(monkey)).toBe(23);
        land(monkey);
        hopInVain(monkey, 1);
        expect(monkey.blocked).toBe(false);
    });

    it('is not blocked any more once halted', () => {
        const monkey = walkingTo(500);
        hopInVain(monkey, 3);

        monkey.halt();

        expect(monkey.blocked).toBe(false);
    });

    it('measures progress from where the goal was set', () => {
        const monkey = standing();
        at(monkey, 400);
        monkey.goTo(600, 3);

        expect(stepsToHop(monkey)).toBe(23);
    });
});

describe('being held up', () => {
    // On the spot for so long, going at his full speed all the same.
    const heldUp = (): MonkeyBody => {
        const monkey = walkingTo(900);
        step(monkey, 62);
        return monkey;
    };

    it('is getting nowhere for a second', () => {
        expect(heldUp().heldUp).toBe(true);

        const monkey = walkingTo(900);
        step(monkey, 61);
        expect(monkey.heldUp).toBe(false);
    });

    it.each<[string, (monkey: MonkeyBody) => void]>([
        [
            'he goes somewhere else',
            (monkey): void => {
                monkey.goTo(100, 3);
            },
        ],
        // At once: a fast screen draws a frame before the engine's next step.
        [
            'a blast throws him',
            (monkey): void => {
                monkey.struck();
            },
        ],
        [
            'something carries him faster than he goes, either way',
            (monkey): void => {
                lift(monkey, 0, -3.1);
                step(monkey);
            },
        ],
    ])('is over when %s', (_, happens) => {
        const monkey = heldUp();

        happens(monkey);

        expect(monkey.heldUp).toBe(false);
    });
});

describe('standing up', () => {
    it('straightens out quickly on his feet: the angle by a fifth and the spin by 3 tenths each step', () => {
        const monkey = standing();
        Body.setAngle(monkey.body, 0.5);
        Body.setAngularVelocity(monkey.body, 0.1);

        step(monkey);

        expect(monkey.body.angle).toBeCloseTo(0.4);
        expect(monkey.body.angularVelocity).toBeCloseTo(0.07);
    });

    it('straightens out slowly in the air, and keeps spinning', () => {
        const monkey = standing();
        lift(monkey, 5);
        Body.setAngle(monkey.body, 0.5);
        Body.setAngularVelocity(monkey.body, 0.1);

        step(monkey);

        expect(monkey.body.angle).toBeCloseTo(0.485);
        expect(monkey.body.angularVelocity).toBeCloseTo(0.1);
    });

    it('forgets the whole turns he made, and takes the shorter way up', () => {
        for (const [angle, left] of [
            [12 * Math.PI + 0.5, 0.485],
            [-4 * Math.PI - 0.5, -0.485],
            [2 * Math.PI - 0.5, -0.485],
        ] as const) {
            const monkey = standing();
            lift(monkey, 5);
            Body.setAngle(monkey.body, angle);
            step(monkey);
            expect(monkey.body.angle).toBeCloseTo(left);
        }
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
    const thrown = (): MonkeyBody => {
        const monkey = standing();
        lift(monkey, -12);
        monkey.afterStep(false);
        return monkey;
    };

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
        const monkey = thrown();

        lift(monkey, -3);
        monkey.afterStep(false);

        expect(monkey.tumbling).toBe(true);
    });

    it('ends after 10 steps on his feet in a row', () => {
        const monkey = thrown();

        land(monkey);
        for (let i = 0; i < 9; i++) {
            monkey.afterStep(false);
            expect(monkey.tumbling).toBe(true);
        }
        monkey.afterStep(false);

        expect(monkey.tumbling).toBe(false);
    });

    it('counts the steps on his feet from the last time he left them', () => {
        const monkey = thrown();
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
        const monkey = thrown();

        monkey.afterStep(true);

        expect(monkey.tumbling).toBe(false);
    });
});

describe('passing through the loose pieces', () => {
    // Told to pass, then to stop: he waits to be clear of them.
    const passed = (): MonkeyBody => {
        const monkey = standing();
        monkey.passThrough(true);
        monkey.passThrough(false);
        return monkey;
    };

    it('collides with every kind of piece to begin with', () => {
        expect(solid(standing())).toBe(true);
    });

    it('stops colliding with the loose pieces, and only with them, once told to', () => {
        const monkey = standing();

        monkey.passThrough(true);

        expect(mask(monkey)).toBe(1 | 4 | 32);
        expect(monkey.body.collisionFilter.category).toBe(16);
    });

    it('keeps passing while the loose pieces are in the way after he is told to stop', () => {
        const monkey = passed();

        monkey.rejoin(() => true);
        monkey.rejoin(() => true);

        expect(solid(monkey)).toBe(false);
    });

    it('collides again at the first step nothing is in the way', () => {
        const monkey = passed();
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

        expect(solid(monkey)).toBe(false);
    });

    it('does not look for loose pieces when he never passed', () => {
        const monkey = standing();

        monkey.passThrough(false);
        monkey.rejoin(() => {
            throw new Error('He never passed.');
        });

        expect(solid(monkey)).toBe(true);
    });

    it('goes on passing when told to again before he was clear', () => {
        const monkey = passed();

        monkey.passThrough(true);
        monkey.rejoin(() => {
            throw new Error('He is passing again.');
        });

        expect(solid(monkey)).toBe(false);
    });
});

// In zero gravity he paddles through the air: the world says so at each step, and he goes for
// the goal's point, not only its x, at 0.6 of its speed.
describe('swimming', () => {
    const afloat = (): MonkeyBody => {
        const monkey = standing();
        at(monkey, 300, 300);
        return monkey;
    };
    // From (300, 300).
    const swimmingTo = (x: number, speed: number, y?: number): MonkeyBody => {
        const monkey = afloat();
        monkey.goTo(x, speed, y);
        return monkey;
    };

    it('heads for the goal in x and y at 0.6 of its speed, in the air or not', () => {
        const monkey = swimmingTo(340, 5, 330);

        swim(monkey);

        expect(monkey.body.velocity.x).toBeCloseTo(2.4);
        expect(monkey.body.velocity.y).toBeCloseTo(1.8);

        const grounded = standing();
        grounded.goTo(500, 5, 665);
        swim(grounded);
        expect(grounded.body.velocity.x).toBeCloseTo(3);
        expect(grounded.body.velocity.y).toBeCloseTo(0);
    });

    it('swims at his own height for a goal with no y', () => {
        const monkey = afloat();
        Body.setVelocity(monkey.body, { x: 0, y: -2 });
        monkey.goTo(100, 5);

        swim(monkey);

        expect(monkey.body.velocity.x).toBeCloseTo(-3);
        expect(monkey.body.velocity.y).toBeCloseTo(0);
    });

    it('goes up for a goal above him', () => {
        const monkey = swimmingTo(300, 5, 100);

        swim(monkey);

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
        const monkey = swimmingTo(500, 5, 100);

        monkey.beforeStep(true, true);

        expect(monkey.body.velocity.x).toBe(0);
    });

    it('stops dead once he arrives', () => {
        const near = swimmingTo(306, 5, 308);
        Body.setVelocity(near.body, { x: 2, y: -1 });
        swim(near);

        expect(near.destination).toBeUndefined();
        expect(near.body.velocity.x).toBe(0);
        expect(near.body.velocity.y).toBe(0);

        const without = swimmingTo(305, 5);
        at(without, 300, 50);
        swim(without);
        expect(without.destination).toBeUndefined();
    });

    it.each([
        { x: 306, y: 308, arrived: true },
        { x: 307, y: 308, arrived: false },
        { x: 300, y: 289.5, arrived: false },
        { x: 294, y: 306, arrived: true },
    ])(
        'is there within 10 px, from (300, 300) to ($x, $y): $arrived',
        ({ x, y, arrived }) => {
            const monkey = swimmingTo(x, 5, y);

            swim(monkey);

            expect(monkey.destination).toBe(arrived ? undefined : x);
        },
    );

    // Which way he heads after a step that begins at x.
    const headingAt = (monkey: MonkeyBody, x: number): number => {
        at(monkey, x, 250);
        swim(monkey);
        return monkey.heading;
    };

    it('keeps his heading while he swims straight up or down, so his legs go on', () => {
        const left = swimmingTo(200, 5, 100);
        expect(left.heading).toBe(-1);
        expect(headingAt(left, 195)).toBe(-1);
        expect(headingAt(left, 205)).toBe(-1);

        const right = swimmingTo(400, 5, 100);
        expect(headingAt(right, 405)).toBe(1);
        expect(headingAt(right, 395)).toBe(1);
    });

    it('turns round once the goal is more than 10 px across', () => {
        const right = swimmingTo(400, 5, 100);
        expect(headingAt(right, 410)).toBe(1);
        expect(headingAt(right, 410.5)).toBe(-1);

        const left = swimmingTo(100, 5, 100);
        expect(headingAt(left, 90)).toBe(-1);
        expect(headingAt(left, 89.5)).toBe(1);
    });

    it('is blocked after three stretches of 23 steps that got him nowhere, with no hop', () => {
        const monkey = swimmingTo(500, 5, 100);

        swim(monkey, 23);
        expect(monkey.body.velocity.y).toBeLessThan(0);
        expect(monkey.body.velocity.y).toBeGreaterThan(-3);

        expect(swimsToBlocked(monkey)).toBe(23 + 23);
    });

    // The next step is the 23rd in vain, or the first of a new count.
    it.each([
        ['less than 0.5 px nearer is none', 300.49, 1 + 23 + 23],
        ['0.5 px nearer is some', 300.5, 1 + 3 * 23],
    ])('counts his progress: %s', (_what, x, steps) => {
        const monkey = swimmingTo(500, 5, 300);
        swim(monkey, 22);

        at(monkey, x, 300);

        expect(swimsToBlocked(monkey)).toBe(steps);
    });

    it('counts nearness in y too, and only a new nearest as progress', () => {
        const monkey = swimmingTo(300, 5, 100);
        at(monkey, 300, 290);
        swim(monkey, 23);

        at(monkey, 300, 295);

        expect(swimsToBlocked(monkey)).toBe(1 + 23 + 23);
    });
});

describe('gravity changing on the way', () => {
    it('lets him fall and walk on when it comes back', () => {
        const monkey = standing();
        monkey.goTo(500, 3, 100);
        at(monkey, 300, 300);
        swim(monkey, 40);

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
        swim(monkey);

        expect(monkey.blocked).toBe(true);
    });

    it('starts him swimming from the floor when it goes', () => {
        const monkey = standing();
        monkey.goTo(500, 3, 100);
        monkey.beforeStep(false, false);
        expect(monkey.body.velocity.y).toBe(0);

        swim(monkey);

        expect(monkey.body.velocity.y).toBeLessThan(0);
    });
});

describe('being flung while he swims', () => {
    const swimming = (): MonkeyBody => {
        const monkey = standing();
        at(monkey, 300, 300);
        monkey.goTo(600, 5, 300);
        return monkey;
    };

    it('a blast or a throw carries him away in zero gravity, then he swims on', () => {
        const monkey = swimming();
        Body.setVelocity(monkey.body, { x: 0, y: -12 });

        swim(monkey);
        expect(monkey.body.velocity.y).toBe(-12);
        expect(monkey.body.velocity.x).toBe(0);

        // Air friction has slowed him to his walking speed: he swims again.
        Body.setVelocity(monkey.body, { x: 0, y: -5 });
        swim(monkey);
        expect(monkey.body.velocity.x).toBeCloseTo(3);
        expect(monkey.body.velocity.y).toBeCloseTo(0);
    });

    it('is carried while faster than his walking speed, and swims at exactly that', () => {
        const fast = swimming();
        Body.setVelocity(fast.body, { x: 0, y: -5.5 });
        swim(fast);
        expect(fast.body.velocity.y).toBeCloseTo(-5.5);

        const edge = swimming();
        Body.setVelocity(edge.body, { x: 0, y: -5 });
        swim(edge);
        expect(edge.body.velocity.x).toBeCloseTo(3);
    });

    it('is not blocked, nor arrived, while he is carried, and counts again after', () => {
        const monkey = swimming();
        swim(monkey, 60);
        Body.setVelocity(monkey.body, { x: 0, y: -12 });
        swim(monkey, 100);
        expect(monkey.blocked).toBe(false);

        // Pushed 150 px away: the way back is no failure to get nearer than before.
        put(monkey, { x: 150, y: 300 });
        expect(swimsToBlocked(monkey)).toBe(3 * 23);
    });

    it('does not stop dead at the goal while he flies through it', () => {
        const monkey = swimming();
        put(monkey, { x: 600, y: 300 }, { x: 0, y: -12 });

        swim(monkey);

        expect(monkey.destination).toBe(600);
        expect(monkey.body.velocity.y).toBe(-12);
    });
});

// Super-monkey: he goes for a point in the air, whatever the gravity.
describe('flying', () => {
    const flyingTo = (x: number, y: number): MonkeyBody => {
        const monkey = standing();
        monkey.fly({ x, y });
        return monkey;
    };

    it('takes off straight at the point at 5 px per step, 0.6 faster at each step', () => {
        // 300 across and 400 up from his centre: a slope of 3, 4 and 5.
        const monkey = flyingTo(600, 265);

        step(monkey);
        expect(monkey.body.velocity.x).toBeCloseTo(3);
        expect(monkey.body.velocity.y).toBeCloseTo(-4);
        step(monkey);
        expect(monkey.body.speed).toBeCloseTo(5.6);
        step(monkey);
        expect(monkey.body.speed).toBeCloseTo(6.2);
    });

    it('gains 0.04 at each step past his full speed of 22', () => {
        const monkey = flyingTo(9000, 665);
        // 5 + 28 * 0.6 = 21.8, then 22.4.
        for (let i = 0; i < 29; i++) {
            step(monkey);
        }
        expect(monkey.body.speed).toBeCloseTo(21.8);
        step(monkey);
        expect(monkey.body.speed).toBeCloseTo(22.4);
        step(monkey);
        expect(monkey.body.speed).toBeCloseTo(22.44);
    });

    it('is at full speed at 22 already', () => {
        const monkey = flyingTo(9000, 665);
        monkey.slow(22 / 5);
        step(monkey);
        expect(monkey.body.speed).toBeCloseTo(22);
        step(monkey);
        expect(monkey.body.speed).toBeCloseTo(22.04);
    });

    it('keeps a share of his speed when he breaks a piece, and gathers it again', () => {
        const monkey = flyingTo(9000, 665);
        step(monkey);

        monkey.slow(0.5);
        step(monkey);
        expect(monkey.body.speed).toBeCloseTo(2.8);
        step(monkey);
        expect(monkey.body.speed).toBeCloseTo(3.4);

        monkey.halt();
        monkey.slow(0.5);
        expect(monkey.flying).toBe(false);
    });

    it('turns to the point wherever it moves, keeping the speed he has gained', () => {
        const monkey = flyingTo(600, 665);
        step(monkey);

        monkey.fly({ x: 300, y: 100 });
        step(monkey);

        expect(monkey.body.velocity.x).toBeCloseTo(0);
        expect(monkey.body.velocity.y).toBeCloseTo(-5.6);
    });

    it('never goes past the point, and stays on it', () => {
        const monkey = standing();
        at(monkey, 300, 300);
        monkey.fly({ x: 302, y: 300 });
        step(monkey);
        expect(monkey.body.velocity.x).toBeCloseTo(2);

        at(monkey, 302, 300);
        step(monkey);
        expect(monkey.body.speed).toBe(0);
    });

    it('aims no lower than where he stands, for a point on the floor', () => {
        const monkey = standing();
        at(monkey, 300, 663);
        monkey.fly({ x: 300, y: 698 });

        step(monkey);

        expect(monkey.body.velocity.y).toBeCloseTo(2);
    });

    it('flies until told to stop, and then stops dead', () => {
        const monkey = standing();
        expect(monkey.flying).toBe(false);
        monkey.fly({ x: 600, y: 265 });
        step(monkey);
        expect(monkey.flying).toBe(true);

        monkey.halt();

        expect(monkey.flying).toBe(false);
        expect(monkey.body.velocity).toEqual({ x: 0, y: 0 });
    });

    it('stops flying, and leaping, when something throws him, at the speed it gave', () => {
        const monkey = flyingTo(600, 265);
        step(monkey);

        monkey.struck();
        Body.setVelocity(monkey.body, { x: 9, y: -9 });
        step(monkey);

        expect(monkey.flying).toBe(false);
        expect(monkey.leaping).toBe(false);
        expect(monkey.body.velocity.x).toBeCloseTo(9);
    });

    it('starts again at 5 px per step the next time', () => {
        const monkey = flyingTo(600, 665);
        step(monkey);
        step(monkey);
        monkey.halt();

        monkey.fly({ x: 600, y: 665 });
        step(monkey);

        expect(monkey.body.speed).toBeCloseTo(5);
    });

    it('leaves where he was walking to, and any tumble', () => {
        const monkey = walkingTo(100);
        lift(monkey, -12);
        monkey.afterStep(false);
        expect(monkey.tumbling).toBe(true);

        monkey.fly({ x: 600, y: 265 });

        expect(monkey.destination).toBeUndefined();
        expect(monkey.tumbling).toBe(false);
    });

    it('is a leap, even begun on his feet: the drop after it is no tumble', () => {
        const monkey = flyingTo(600, 665);
        step(monkey);
        monkey.afterStep(false);
        step(monkey);
        expect(monkey.leaping).toBe(true);

        monkey.halt();
        lift(monkey, 14);
        monkey.afterStep(false);

        expect(monkey.tumbling).toBe(false);
    });

    it('faces the way he goes, and keeps facing it straight up', () => {
        const monkey = flyingTo(100, 265);
        step(monkey);
        expect(monkey.heading).toBe(-1);

        monkey.fly({ x: 305, y: 265 });
        step(monkey);
        expect(monkey.heading).toBe(-1);

        monkey.fly({ x: 600, y: 265 });
        step(monkey);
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
            step(monkey);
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

        step(monkey);

        expect(monkey.angle).toBeCloseTo((-Math.PI / 4) * 0.2);
        expect(monkey.body.angularSpeed).toBeCloseTo(0);
    });

    it('meets the ground and the pinned pieces only, zero gravity or not', () => {
        const monkey = flyingTo(600, 265);
        expect(mask(monkey)).toBe(1 | 4);

        monkey.closeIn(true, true);
        expect(mask(monkey)).toBe(1 | 4);
    });

    it('is in front of the page for as long as he flies', () => {
        const monkey = standing();
        expect(monkey.aloft).toBe(false);
        monkey.fly({ x: 600, y: 265 });
        expect(monkey.aloft).toBe(true);
        at(monkey, 300, 300);

        monkey.halt();
        expect(monkey.aloft).toBe(false);
        monkey.passThrough(false);
        monkey.rejoin((pinned) => {
            expect(pinned).toBe(false);
            return true;
        });
        expect(solid(monkey)).toBe(false);

        monkey.rejoin(() => false);
        expect(monkey.body.collisionFilter).toEqual(
            standing().body.collisionFilter,
        );
    });
});

describe('in the background', () => {
    const away = (size = 0.5): MonkeyBody => {
        const monkey = standing();
        monkey.recede({ x: 400, y: 600 }, size);
        return monkey;
    };

    it('is nowhere else, and as big as he always is', () => {
        const monkey = standing();

        expect([monkey.away, monkey.size]).toEqual([false, 1]);
        monkey.comeForward();
        expect(monkey.aloft).toBe(false);
        expect(monkey.body.collisionFilter.group).toBe(0);
        expect(solid(monkey)).toBe(true);
    });

    it('has his soles where he is told, at the size he is there', () => {
        const monkey = away();

        expect(monkey.away).toBe(true);
        expect(monkey.size).toBe(0.5);
        expect(monkey.position).toEqual({ x: 400, y: 582.5 });
        const filter = monkey.body.collisionFilter;
        monkey.recede({ x: 410, y: 590 }, 0.4);
        // Already there: only moved.
        expect(monkey.body.collisionFilter).toBe(filter);
        expect(monkey.size).toBe(0.4);
        expect(monkey.position).toEqual({ x: 410, y: 576 });
    });

    it('is still and upright there, touched by nothing, and on his feet', () => {
        const monkey = walkingTo(800);
        Body.setAngle(monkey.body, 1);
        Body.setVelocity(monkey.body, { x: 5, y: 5 });
        monkey.recede({ x: 400, y: 600 }, 0.5);
        step(monkey, 10);

        expect(monkey.angle).toBe(0);
        expect(monkey.body.isStatic).toBe(true);
        expect(monkey.heading).toBe(0);
        expect(monkey.grounded).toBe(true);
        expect(mask(monkey)).toBe(0);
        expect(monkey.size).toBe(0.5);
        // What was to end his passing through the pieces has no say there.
        monkey.passThrough(false);
        monkey.rejoin(() => true);
        expect(mask(monkey)).toBe(0);
    });

    it('comes back in front of the page, still, and grows to his size', () => {
        const monkey = away();

        monkey.comeForward();
        expect(monkey.aloft).toBe(true);

        expect(monkey.away).toBe(false);
        expect(monkey.body.isStatic).toBe(false);
        expect(monkey.body.velocity).toEqual({ x: 0, y: 0 });
        // Clear of the loose pieces only once he is on the floor.
        expect(mask(monkey)).toBe(1 | 4 | 32);
        monkey.rejoin(() => false);
        expect(solid(monkey)).toBe(false);
        expect(monkey.size).toBe(0.5);
        step(monkey);
        expect(monkey.size).toBeCloseTo(0.535);
        step(monkey, 13);
        expect(monkey.size).toBeCloseTo(0.99);
        step(monkey, 2);
        expect(monkey.size).toBe(1);
    });

    it('is in front of the page until he is back on the floor, or nothing weighs', () => {
        const monkey = away();
        monkey.comeForward();
        monkey.support(true);
        monkey.afterStep(false);
        expect(monkey.aloft).toBe(true);
        Body.setPosition(monkey.body, { x: 400, y: 665 });
        monkey.afterStep(false);
        expect(monkey.aloft).toBe(false);
        monkey.rejoin(() => false);
        expect(solid(monkey)).toBe(true);

        const floating = away();
        floating.comeForward();
        floating.closeIn(true, true);
        floating.afterStep(false);
        expect(floating.aloft).toBe(false);
    });

    it('comes back with nothing under him, though he had long stood still before', () => {
        const monkey = standing();
        step(monkey, 60);
        monkey.recede({ x: monkey.position.x, y: 400 }, 1);

        monkey.comeForward();

        expect(monkey.grounded).toBe(false);
        step(monkey);
        expect(monkey.grounded).toBe(false);
    });

    it('is over once he is put somewhere in the page', () => {
        const monkey = away();

        monkey.placeAt({ x: 100, y: 665 });

        expect(monkey.away).toBe(false);
        expect(monkey.position).toEqual({ x: 100, y: 665 });
    });
});

describe('being half as big again', () => {
    const tall = (): MonkeyBody => new MonkeyBody(300, FLOOR, 1.5);
    // His middle when he stands, and his soles so far over the floor.
    const over = (monkey: MonkeyBody, far: number): void => {
        at(monkey, monkey.position.x, FLOOR - 52.5 - far);
    };

    it('is a bigger body on the same floor, drawn as big', () => {
        const monkey = tall();
        expect(monkey.position).toEqual({ x: 300, y: 647.5 });
        expect(monkey.top).toBe(595);
        expect(monkey.soles).toEqual({ x: 300, y: 700 });
        expect(monkey).toMatchObject({ scale: 1.5, drawn: 1.5, size: 1 });
        expect(monkey.spring).toBeCloseTo(Math.sqrt(1.5));
        expect(standing()).toMatchObject({ scale: 1, spring: 1, drawn: 1 });
    });

    it('is drawn smaller in the background, as much as at any size', () => {
        const monkey = tall();
        monkey.recede({ x: 400, y: 500 }, 0.4);
        expect(monkey.drawn).toBeCloseTo(0.6);
        expect(monkey.position).toEqual({ x: 400, y: 479 });
    });

    it('walks as much faster, and arrives as much sooner', () => {
        const monkey = tall();
        monkey.goTo(500, 3);
        step(monkey);
        expect(monkey.body.velocity.x).toBeCloseTo(4.5);

        expect(monkey.arrival).toBe(15);
        at(monkey, 484.9, 647.5);
        step(monkey);
        expect(monkey.destination).toBe(500);
        at(monkey, 485.1, 647.5);
        step(monkey);
        expect(monkey.destination).toBeUndefined();
    });

    it('turns to a goal once it is further than he arrives', () => {
        const facing = (x: number): number => {
            const monkey = tall();
            monkey.goTo(200, 3, 100);
            at(monkey, x, 647.5);
            swim(monkey);
            return monkey.heading;
        };
        expect(facing(185.1)).toBe(-1);
        expect(facing(184.9)).toBe(1);
        const back = (x: number): number => {
            const monkey = tall();
            monkey.goTo(400, 3, 100);
            at(monkey, x, 647.5);
            swim(monkey);
            return monkey.heading;
        };
        expect(back(414.9)).toBe(1);
        expect(back(415.1)).toBe(-1);
    });

    it('swims there, and stops as near', () => {
        const monkey = tall();
        monkey.goTo(500, 3);
        swim(monkey);
        expect(monkey.body.velocity.x).toBeCloseTo(4.5 * 0.6);
        at(monkey, 485.1, 647.5);
        swim(monkey);
        expect(monkey.destination).toBeUndefined();
    });

    it('drops straight over the spot he goes to', () => {
        const fallsAt = (x: number): number => {
            const monkey = tall();
            monkey.goTo(500, 3);
            put(monkey, { x, y: 300 }, { x: 2, y: 5 });
            step(monkey);
            return monkey.body.velocity.x;
        };
        expect(fallsAt(484.9)).toBe(2);
        expect(fallsAt(485.1)).toBe(0);
    });

    it('jumps and hops as high for his size: as much again', () => {
        const spring = Math.sqrt(1.5);
        const monkey = tall();
        monkey.launch(2, -10);
        expect(monkey.body.velocity.x).toBeCloseTo(2 * spring);
        expect(monkey.body.velocity.y).toBeCloseTo(-10 * spring);

        const stuck = tall();
        stuck.goTo(500, 3);
        for (let i = 0; i < 23; i++) {
            at(stuck, 300, 647.5);
            step(stuck);
        }
        expect(stuck.body.velocity.y).toBeCloseTo(-9 * spring);
    });

    it('steps over what is as low for him', () => {
        const isUp = (far: number): boolean => {
            const monkey = tall();
            over(monkey, far);
            return monkey.isUp;
        };
        expect(isUp(LOW * 1.5 - 0.1)).toBe(false);
        expect(isUp(LOW * 1.5 + 0.1)).toBe(true);

        const monkey = tall();
        over(monkey, 200);
        monkey.support(true);
        monkey.stepDown();
        over(monkey, 200 - LOW * 1.5);
        expect(monkey.leaving).toBe(true);
        over(monkey, 199.9 - LOW * 1.5);
        expect(monkey.leaving).toBe(false);
    });

    it('tumbles when thrown faster than he hops', () => {
        const tumbles = (vy: number): boolean => {
            const monkey = tall();
            put(monkey, { x: 300, y: 300 }, { x: 0, y: vy });
            monkey.afterStep(false);
            return monkey.tumbling;
        };
        expect(tumbles(12.2)).toBe(false);
        expect(tumbles(12.3)).toBe(true);
    });

    it('flies no lower than he stands', () => {
        const monkey = tall();
        monkey.fly({ x: 300, y: 900 });
        step(monkey);
        expect(monkey.body.velocity.y).toBeCloseTo(0);
    });

    it('counts his own moves for no more than at the size of his art', () => {
        const spring = Math.sqrt(1.5);
        const monkey = tall();
        expect(monkey.effort).toBe(1);
        monkey.goTo(500, 3);
        expect(monkey.effort).toBe(1.5);
        // A blast takes him faster than he walks, either way.
        lift(monkey, 0, 4.5);
        expect(monkey.effort).toBe(1.5);
        lift(monkey, 0, 4.6);
        expect(monkey.effort).toBe(1);
        lift(monkey, 0, -4.6);
        expect(monkey.effort).toBe(1);
        // Off the ground for 5 steps he still walks, then he falls.
        lift(monkey, 4.5);
        for (let i = 0; i < 5; i++) {
            monkey.afterStep(false);
        }
        expect(monkey.effort).toBe(1.5);
        monkey.afterStep(false);
        expect(monkey.effort).toBe(1);
        monkey.launch(0, -10);
        expect(monkey.effort).toBeCloseTo(spring);
        monkey.fly({ x: 0, y: 0 });
        step(monkey);
        expect(monkey.leaping).toBe(true);
        expect(monkey.effort).toBe(1);
        monkey.halt();
        monkey.hang(true);
        expect(monkey.effort).toBe(1.5);
    });

    it('counts for the hand’s the way it throws him, however short he is in the air', () => {
        const monkey = new MonkeyBody(300, FLOOR, 4);
        monkey.goTo(500, 3);
        lift(monkey, 12);
        expect(monkey.effort).toBe(4);
        lift(monkey, 12.1);
        expect(monkey.effort).toBe(1);
        // He hops at 18.
        lift(monkey, -18);
        expect(monkey.effort).toBe(4);
        lift(monkey, -18.1);
        expect(monkey.effort).toBe(1);
    });

    it('counts for his own what he does by his hands, but on a piece that falls with him', () => {
        const monkey = tall();
        monkey.goTo(900, 3);
        monkey.hang(true);
        expect(monkey.effort).toBe(1.5);
        monkey.beforeStep(false);
        expect(monkey.effort).toBe(1.5);
        monkey.beforeStep(false, false, true);
        expect(monkey.effort).toBe(1);
        monkey.beforeStep(false);
        expect(monkey.effort).toBe(1.5);
    });

    it('counts his swim as his own, however long he is off the ground', () => {
        const monkey = tall();
        monkey.goTo(900, 3, 300);
        lift(monkey, 0);
        for (let i = 0; i < 10; i++) {
            monkey.beforeStep(false, true);
            monkey.afterStep(false);
        }
        expect(monkey.effort).toBe(1.5);
        // Carried off faster than his goal, 4.5 px a step, whichever way.
        Body.setVelocity(monkey.body, { x: 0, y: -4.5 });
        expect(monkey.effort).toBe(1.5);
        Body.setVelocity(monkey.body, { x: 3, y: -3.5 });
        expect(monkey.effort).toBe(1);
        // Gravity is back: he falls.
        Body.setVelocity(monkey.body, { x: 0, y: 0 });
        monkey.beforeStep(false);
        expect(monkey.effort).toBe(1);
        // Going nowhere, he only drifts.
        monkey.halt();
        monkey.beforeStep(false, true);
        expect(monkey.effort).toBe(1);
    });
});
