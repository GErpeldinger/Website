import { describe, expect, it } from 'vitest';
import type { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import type { MonkeyRequest } from '../../../../assets/game/ports/monkey';
import { MONKEY, type PieceSpec } from '../../../../assets/game/physics/world';
import {
    holdCigarette,
    put,
    setup,
    spec,
    underway,
    type Harness,
    TWICE,
    cigaretteAt,
} from './motor_fixture';

describe('jumping', () => {
    it('leaves the ground at the speed asked and ends once he is back on it', () => {
        const harness = setup();
        harness.frame(30);

        const jump = harness.ask({ type: 'jump', vx: 3, vy: -10 });
        expect(harness.motor.busy).toBe(true);
        harness.frame(3);
        expect(harness.monkey.position.y).toBeLessThan(660);
        expect(harness.monkey.position.x).toBeGreaterThan(305);
        expect(jump.outcomes).toEqual([]);

        harness.until(() => jump.outcomes.length > 0);

        expect(jump.outcomes).toEqual(['done']);
        expect(harness.monkey.grounded).toBe(true);
        expect(harness.motor.busy).toBe(false);
    });

    describe('with a reach', () => {
        // The cigarette is held 70 px over his head, still.
        const holdingOverhead = (): Harness => {
            const harness = setup();
            holdCigarette(harness, ({ position, top }) => ({
                x: position.x + 40,
                y: top - 70,
            }));
            return harness;
        };

        it('ends in the air once the cigarette is within it of his head', () => {
            const harness = holdingOverhead();

            const jump = harness.carryOut({
                type: 'jump',
                vx: 2,
                vy: -9,
                reach: 30,
            });

            expect(jump).toEqual(['done']);
            expect(harness.monkey.grounded).toBe(false);
        });

        it('ends so too when the visitor has just let go of it', () => {
            const harness = holdingOverhead();
            harness.world.release({ x: 0, y: 0 });

            harness.carryOut({ type: 'jump', vx: 2, vy: -9, reach: 30 });

            expect(harness.monkey.grounded).toBe(false);
        });

        it('ends on landing when none is given', () => {
            const harness = holdingOverhead();

            harness.carryOut({ type: 'jump', vx: 2, vy: -9 });

            expect(harness.monkey.grounded).toBe(true);
        });

        it('keeps jumping while it is further than the reach', () => {
            const harness = holdingOverhead();

            harness.carryOut({ type: 'jump', vx: 0, vy: -6, reach: 10 });

            expect(harness.monkey.grounded).toBe(true);
        });
    });

    it('ends at the top when told so', () => {
        const harness = setup();
        harness.frame(30);
        const { outcomes } = harness.ask({
            type: 'jump',
            vx: 0,
            vy: -8,
            top: true,
        });
        const ys: number[] = [];
        // A frame of a fast display, in which the world does not step.
        harness.frame(1, 0);
        expect(outcomes).toEqual([]);

        harness.until(() => {
            ys.push(harness.monkey.position.y);
            return outcomes.length > 0;
        });

        expect(outcomes).toEqual(['done']);
        expect(harness.monkey.grounded).toBe(false);
        // The first step that brought him down.
        expect(ys.at(-1)).toBeGreaterThan(ys.at(-2) ?? 0);
        expect(ys.at(-2)).toBeLessThanOrEqual(ys.at(-3) ?? 0);
        expect(Math.min(...ys)).toBeLessThan(600);
    });

    it('is neither a tumble nor a fall, however high', () => {
        const harness = setup();
        harness.frame(30);

        const jump = harness.ask({ type: 'jump', vx: 0, vy: -14 });
        harness.frame(2);
        expect(harness.last().pose).toBe('stand');
        harness.until(() => jump.outcomes.length > 0);

        expect(harness.last().pose).toBe('stand');
        expect(harness.heard('monkey.hit')).toEqual([]);
    });

    it('fails when gravity goes on the way: he would never land', () => {
        const { world, monkey, ask, frame } = setup();
        const { outcomes } = ask({ type: 'jump', vx: 0, vy: -6 });
        frame(5);
        expect(outcomes).toEqual([]);

        world.setZeroGravity(true);
        frame();

        expect(outcomes).toEqual(['failed']);
        expect(monkey.grounded).toBe(false);
    });

    it('fails when he is not on his feet', () => {
        const harness = setup();
        harness.frame(30);
        put(harness.monkey, { x: 300, y: 300 }, { x: 0, y: 3 });

        const jump = harness.ask({ type: 'jump', vx: 0, vy: -10 });

        expect(jump.outcomes).toEqual(['failed']);
    });

    it('stops walking where he was going', () => {
        const harness = setup();
        const walk = harness.ask({ type: 'go', to: { x: 800 } });
        harness.frame(2);

        harness.ask({ type: 'jump', vx: 0, vy: -10 });

        expect(harness.monkey.destination).toBeUndefined();
        expect(walk.outcomes).toEqual(['failed']);
    });

    it('halts him when cut short', () => {
        const harness = setup();
        harness.frame(30);
        const jump = harness.ask({ type: 'jump', vx: 4, vy: -10 });
        harness.frame(2);

        jump.task.cancel();
        harness.frame(1);

        expect(jump.outcomes).toEqual([]);
        expect(harness.monkey.body.velocity.x).toBe(0);
    });
});

describe('flying at the cigarette', () => {
    // The cigarette he lost, in the visitor's hand near the top of the page.
    const heldHigh = (specs: PieceSpec[] = []): Harness => {
        const harness = setup({ specs });
        holdCigarette(harness, () => ({ x: 700, y: 40 }));
        return harness;
    };
    // He has been flying at it for `frames`.
    const flying = (frames: number): ReturnType<typeof underway> =>
        underway(heldHigh(), { type: 'fly' }, frames);
    const gap = ({ world, monkey }: Harness): number => {
        const view = world.cigarette();
        return Math.hypot(
            (view?.x ?? NaN) - monkey.position.x,
            (view?.y ?? NaN) - monkey.position.y,
        );
    };

    it('goes up to it from the ground, and stops dead within 40 px of it', () => {
        const harness = heldHigh();

        const fly = harness.ask({ type: 'fly' });
        expect(harness.motor.busy).toBe(true);
        harness.frame(10);
        expect(fly.outcomes).toEqual([]);
        harness.until(() => fly.outcomes.length > 0);

        expect(fly.outcomes).toEqual(['done']);
        expect(gap(harness)).toBeLessThan(40);
        expect(gap(harness)).toBeGreaterThan(20);
        expect(harness.monkey.flying).toBe(false);
        expect(harness.monkey.body.speed).toBe(0);
    });

    it('is shown flying, with no step of his legs, and a line does not cover it', () => {
        const harness = heldHigh();
        harness.ask({ type: 'fly' });
        harness.ask({ type: 'pose', pose: 'talk', ms: 800 }, 'overlay');

        harness.frame(5);

        expect(harness.last()).toMatchObject({
            pose: 'fly',
            gait: undefined,
            facing: 'right',
        });
    });

    it('follows it as the hand moves it, and wins in the end', () => {
        const harness = heldHigh();
        const fly = harness.ask({ type: 'fly' });

        // Round and round, 12 px per step: more than twice as fast as he takes off.
        let turn = 0;
        harness.until(() => {
            turn += 12 / 250;
            harness.world.drag({
                x: 500 + 250 * Math.cos(turn),
                y: 300 + 250 * Math.sin(turn),
            });
            return fly.outcomes.length > 0;
        }, 900);

        expect(fly.outcomes).toEqual(['done']);
    });

    it('goes down to one the visitor let go of, lying on the floor', () => {
        const { harness, outcomes } = flying(30);

        harness.world.release({ x: 0, y: 0 });
        harness.until(() => outcomes.length > 0);

        expect(outcomes).toEqual(['done']);
        expect(harness.world.cigarette()).toBeDefined();
    });

    it('goes through the page to it, breaking what he strikes at full speed, and drops onto what is left', () => {
        const wide = { width: 900, height: 40 };
        const harness = heldHigh([
            spec(1, 500, 560, wide),
            spec(2, 500, 150, wide),
        ]);

        harness.carryOut({ type: 'fly' });
        expect(harness.monkey.position.y).toBeLessThan(300);
        harness.frame(120);

        expect(harness.world.piece(1)?.pinned).toBe(true);
        expect(harness.world.piece(2)?.pinned).toBe(false);
        // The one he broke lies there under him.
        expect(harness.monkey.soles.y).toBeCloseTo(500, -1);
        expect(harness.monkey.grounded).toBe(true);
    });

    it('drops him to the floor without hurting him', () => {
        const harness = heldHigh();
        harness.carryOut({ type: 'fly' });

        harness.until(() => harness.monkey.grounded);

        expect(harness.monkey.onFloor).toBe(true);
        expect(harness.last().pose).toBe('stand');
        expect(harness.heard('monkey.hit')).toEqual([]);
    });

    it('fails at once when none is lost', () => {
        const harness = setup();

        expect(harness.ask({ type: 'fly' }).outcomes).toEqual(['failed']);
        expect(harness.monkey.flying).toBe(false);
    });

    it('does not take off in the visitor’s hand', () => {
        const harness = heldHigh();
        harness.world.release({ x: 0, y: 0 });
        harness.frame(90);
        harness.world.grab(MONKEY, harness.monkey.position);

        const fly = harness.ask({ type: 'fly' });

        expect(fly.outcomes).toEqual(['failed']);
        expect(harness.monkey.flying).toBe(false);
    });

    it('fails, and stops him, when the cigarette goes on the way', () => {
        const { harness, outcomes } = flying(20);

        harness.world.pickUpCigarette(true);
        harness.frame();

        expect(outcomes).toEqual(['failed']);
        expect(harness.monkey.flying).toBe(false);
    });

    it('fails when a blast throws him, and does not take off again', () => {
        const { harness, outcomes } = flying(20);

        harness.monkey.struck();
        harness.frame();

        expect(outcomes).toEqual(['failed']);
        expect(harness.monkey.flying).toBe(false);
    });

    it('stops him where he is when it is cut short', () => {
        const { harness, task } = flying(20);

        task.cancel();

        expect(harness.monkey.flying).toBe(false);
        expect(harness.monkey.body.speed).toBe(0);
        harness.until(() => harness.monkey.grounded);
        expect(harness.monkey.onFloor).toBe(true);
    });

    it('fails when the page is measured again', () => {
        const { harness, outcomes } = flying(20);

        harness.rebuild();
        harness.frame();

        expect(outcomes).toEqual(['failed']);
        expect(harness.monkey.flying).toBe(false);
    });
});

describe('one twice as big', () => {
    // How far the cigarette, held up there, is from him as he has it.
    const taken = (
        request: MonkeyRequest,
        from: (monkey: MonkeyBody) => number,
    ): number => {
        const harness = setup({ bounds: TWICE });
        holdCigarette(harness, () => ({ x: 640, y: 900 }));
        put(harness.monkey, { x: 640, y: 1330 });
        harness.frame(5);
        expect(harness.carryOut(request)).toEqual(['done']);
        const { x, y } = cigaretteAt(harness.world);
        const { monkey } = harness;
        return Math.hypot(monkey.position.x - x, from(monkey) - y);
    };

    it('has it within 60 px of his head in a jump', () => {
        const jump = { type: 'jump', vx: 0, vy: -14, reach: 30 } as const;
        const far = taken(jump, ({ top }) => top);
        expect(far).toBeLessThanOrEqual(60);
        expect(far).toBeGreaterThan(40);
    });

    it('has it within 80 px of his middle in flight', () => {
        const far = taken({ type: 'fly' }, ({ position }) => position.y);
        expect(far).toBeLessThanOrEqual(80);
        expect(far).toBeGreaterThan(55);
    });
});
