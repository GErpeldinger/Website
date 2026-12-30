import { Body } from 'matter-js';
import { describe, expect, it, vi } from 'vitest';
import { retargets } from '../../../../assets/game/motor/walking';
import { CIGARETTE, MONKEY, STEP } from '../../../../assets/game/physics/world';
import type { MonkeyRequest } from '../../../../assets/game/ports/monkey';
import {
    floating,
    holdCigarette,
    loosen,
    pieces,
    put,
    setup,
    spec,
    type Harness,
    TWICE,
    twice,
    lay,
} from './motor_fixture';
import { cigaretteAt } from '../physics/world_fixture';

// Within this of the goal he has arrived.
const ARRIVED = 10;

describe('walking', () => {
    it('goes to the spot, steps all the way, and ends within 10 px of it', () => {
        const { monkey, last, ask, until, frame } = setup();

        const walk = ask({ type: 'go', to: { x: 600 } });
        frame(5);
        expect(last().gait).toBe('walk');
        expect(walk.outcomes).toEqual([]);
        until(() => walk.outcomes.length > 0);

        expect(walk.outcomes).toEqual(['done']);
        expect(Math.abs(monkey.position.x - 600)).toBeLessThanOrEqual(10);
        frame();
        expect(last().gait).toBeUndefined();
        expect(monkey.body.velocity.x).toBeCloseTo(0, 0);
    });

    // The director's free JSON may hold a null.
    it.each<[string | null | undefined, number, string]>([
        [undefined, 3, 'walk'],
        [null, 3, 'walk'],
        ['walk', 3, 'walk'],
        ['run', 6.5, 'run'],
        ['chase', 4.2, 'chase'],
    ])(
        'goes, when the pace is %s, at %d px per step, his legs at a %s',
        (pace, speed, gait) => {
            const { monkey, last, ask, frame } = setup();
            const goTo = vi.spyOn(monkey, 'goTo');

            ask({ type: 'go', to: { x: 800 }, pace } as MonkeyRequest);
            frame(5);

            expect(goTo.mock.calls).toEqual([[800, speed, undefined]]);
            expect(last().gait).toBe(gait);
        },
    );

    it('walks again after a run', () => {
        const { last, ask, frame, carryOut } = setup();
        carryOut({ type: 'go', to: { x: 500 }, pace: 'run' });

        ask({ type: 'go', to: { x: 100 } });
        frame(5);

        expect(last().gait).toBe('walk');
    });

    it('stays between the walls: he cannot go nearer than his half width', () => {
        const left = setup();
        const toLeft = left.carryOut({ type: 'go', to: { x: -50 } });
        expect(toLeft).toEqual(['done']);
        expect(left.monkey.position.x).toBeLessThanOrEqual(30);
        expect(left.monkey.position.x).toBeGreaterThanOrEqual(19);

        const right = setup();
        const toRight = right.carryOut({ type: 'go', to: { x: 2000 } });
        expect(toRight).toEqual(['done']);
        expect(right.monkey.position.x).toBeGreaterThanOrEqual(970);
        expect(right.monkey.position.x).toBeLessThanOrEqual(981);
    });

    it('is there already when the spot is within 10 px', () => {
        const { motor, carryOut } = setup();

        const walk = carryOut({ type: 'go', to: { x: 305 } });

        expect(walk).toEqual(['done']);
        expect(motor.busy).toBe(false);
    });

    it('fails when something he cannot climb stands in the way, and stops there', () => {
        const { monkey, motor, carryOut } = setup({
            specs: [spec(1, 500, 300, { width: 40, height: 800 })],
        });

        const walk = carryOut({ type: 'go', to: { x: 800 } });

        expect(walk).toEqual(['failed']);
        expect(monkey.destination).toBeUndefined();
        expect(monkey.blocked).toBe(false);
        expect(motor.busy).toBe(false);
        expect(monkey.position.x).toBeLessThan(500);
    });

    it('hops a low obstacle on his way', () => {
        const { monkey, carryOut } = setup({
            specs: [spec(1, 500, 680, { width: 40, height: 40 })],
        });

        const walk = carryOut({ type: 'go', to: { x: 800 } });

        expect(walk).toEqual(['done']);
        expect(monkey.position.x).toBeGreaterThan(780);
    });

    it('waits for the visitor to put him down, then goes on', () => {
        const { world, ask, frame, until, monkey } = setup();
        const walk = ask({ type: 'go', to: { x: 800 } });
        frame(3);

        world.grab(MONKEY, { x: 300, y: 665 });
        frame(60);
        expect(walk.outcomes).toEqual([]);
        world.release({ x: 0, y: 0 });
        until(() => walk.outcomes.length > 0);

        expect(walk.outcomes).toEqual(['done']);
        expect(Math.abs(monkey.position.x - 800)).toBeLessThanOrEqual(10);
    });

    it('is cut short where he is, without an outcome', () => {
        const { monkey, last, ask, frame, motor } = setup();
        const walk = ask({ type: 'go', to: { x: 800 } });
        frame(10);

        walk.task.cancel();
        frame(5);

        expect(walk.outcomes).toEqual([]);
        expect(monkey.destination).toBeUndefined();
        expect(monkey.body.velocity.x).toBeCloseTo(0, 0);
        expect(motor.busy).toBe(false);
        expect(last().gait).toBeUndefined();
        expect(monkey.position.x).toBeLessThan(400);
    });

    it('is cut short for good: cancelling twice, or after the end, does nothing', () => {
        const { ask, until, motor } = setup();
        const first = ask({ type: 'go', to: { x: 800 } });
        first.task.cancel();
        const second = ask({ type: 'go', to: { x: 400 } });

        first.task.cancel();
        until(() => second.outcomes.length > 0);
        second.task.cancel();

        expect(first.outcomes).toEqual([]);
        expect(second.outcomes).toEqual(['done']);
        expect(motor.busy).toBe(false);
    });

    it('gives way to the next request, which the old one does not outlive', () => {
        const { monkey, ask, carryOut } = setup();
        const toRight = ask({ type: 'go', to: { x: 800 } });

        const toLeft = carryOut({ type: 'go', to: { x: 100 } });

        expect(toRight.outcomes).toEqual(['failed']);
        expect(toLeft).toEqual(['done']);
        expect(monkey.position.x).toBeLessThan(120);
    });

    it('goes on in the new world when the page is measured again', () => {
        const harness = setup();
        const walk = harness.ask({ type: 'go', to: { x: 800 } });
        harness.frame(20);
        const x = harness.monkey.position.x;

        harness.rebuild();
        harness.frame(2);
        expect(harness.monkey.position.x).toBeGreaterThan(x - 1);
        expect(harness.monkey.position.x).toBeLessThan(x + 10);
        expect(harness.monkey.destination).toBe(800);
        harness.until(() => walk.outcomes.length > 0);

        expect(walk.outcomes).toEqual(['done']);
        expect(Math.abs(harness.monkey.position.x - 800)).toBeLessThanOrEqual(
            10,
        );
    });

    it('does not turn to a new goal for a target that hardly moved, nor lose his count', () => {
        const harness = setup();
        const goTo = vi.spyOn(harness.monkey, 'goTo');

        harness.ask({ type: 'go', to: { x: 800 } });
        harness.frame(30);

        expect(goTo).toHaveBeenCalledTimes(1);
    });
});

describe('running from the top of a piece', () => {
    // Standing on piece 1, 400 px over the floor.
    const up = (specs = [spec(1, 500, 300)]): Harness => {
        const harness = setup({ specs });
        put(harness.monkey, { x: 500, y: 244 });
        harness.frame(20);
        return harness;
    };
    // The frames he hung for on the way, in as many goes as there are entries.
    const hangs = (
        { world, frame }: Harness,
        outcomes: readonly string[],
    ): number[] => {
        const goes: number[] = [];
        for (let i = 0, was = false; i < 900 && outcomes.length === 0; i++) {
            const is = world.hang === 'hanging';
            if (is) {
                goes.push((was ? (goes.pop() ?? 0) : 0) + 1);
            }
            was = is;
            frame();
        }
        return goes;
    };

    it('hangs from it for a moment, drops, and runs on', () => {
        const harness = up();
        const { monkey, ask, heard } = harness;
        const { outcomes } = ask({ type: 'go', to: { x: 200 }, pace: 'run' });

        const goes = hangs(harness, outcomes);

        expect(outcomes).toEqual(['done']);
        expect(goes).toHaveLength(1);
        expect(goes[0]).toBeGreaterThanOrEqual(15);
        expect(goes[0]).toBeLessThanOrEqual(18);
        expect(Math.abs(monkey.position.x - 200)).toBeLessThanOrEqual(10);
        expect(monkey.onFloor).toBe(true);
        expect(heard('item.freed')).toEqual([]);
    });

    it('does it once, though he lands on another', () => {
        const harness = up([spec(1, 500, 300), spec(2, 500, 480)]);
        const { outcomes } = harness.ask({
            type: 'go',
            to: { x: 200 },
            pace: 'run',
        });
        expect(hangs(harness, outcomes)).toHaveLength(1);
        expect(outcomes).toEqual(['done']);
    });

    it.each(['walk', 'chase'] as const)(
        'does not when he goes at a %s: he steps off its end',
        (pace) => {
            const harness = up();
            const { outcomes } = harness.ask({
                type: 'go',
                to: { x: 200 },
                pace,
            });
            expect(hangs(harness, outcomes)).toEqual([]);
            expect(outcomes).toEqual(['done']);
        },
    );

    it('steps off its end with his hands full, on one goal', () => {
        const harness = setup({
            specs: [spec(1, 500, 300), spec(2, 600, 680)],
            loose: [2],
            monkeyAt: 530,
        });
        expect(harness.carryOut({ type: 'carry', piece: 2 })).toEqual(['done']);
        put(harness.monkey, { x: 500, y: 244 });
        harness.frame(20);
        const goTo = vi.spyOn(harness.monkey, 'goTo');
        const { outcomes } = harness.ask({
            type: 'go',
            to: { x: 200 },
            pace: 'run',
        });
        expect(hangs(harness, outcomes)).toEqual([]);
        expect(outcomes).toEqual(['done']);
        expect(goTo).toHaveBeenCalledOnce();
    });

    it('waits to be on his feet', () => {
        const harness = setup({ specs: [spec(1, 500, 300)] });
        put(harness.monkey, { x: 500, y: 240 }, { x: 0, y: 1 });
        harness.ask({ type: 'go', to: { x: 200 }, pace: 'run' });
        expect(harness.world.edgeBelow).toBe(true);
        harness.frame();
        expect(harness.world.hang).toBe('failed');
    });
});

describe('walking to a spot under what he stands on', () => {
    // Two lines, one over the other, and what he stands on at each stop.
    const levels = (pace: 'walk' | 'run', from: number): number[] => {
        const harness = setup({
            specs: [
                spec(1, 500, 300, { width: 400 }),
                spec(2, 500, 480, { width: 400 }),
            ],
        });
        const { world, monkey, ask, frame } = harness;
        put(monkey, { x: from, y: 280 - 35 });
        frame(30);
        const { outcomes } = ask({ type: 'go', to: { x: 500 }, pace });
        const stops = new Set<number | undefined>();
        for (let i = 0; i < 600 && outcomes.length === 0; i++) {
            if (monkey.grounded) {
                const near = (level: number): boolean =>
                    Math.abs(monkey.soles.y - level) < 3;
                stops.add([280, 460, 700].find(near));
            }
            frame();
        }
        frame(10);
        expect(outcomes).toEqual(['done']);
        expect(Math.abs(monkey.position.x - 500)).toBeLessThan(12);
        expect(world.allHome()).toBe(true);
        return [...stops].filter((stop) => stop !== undefined);
    };

    it('goes there first, then down by his hands, without a stop on the way', () => {
        expect(levels('walk', 380)).toEqual([280, 700]);
    });

    it('goes down from as far from it as he may stop', () => {
        const harness = setup({ specs: [spec(1, 500, 300, { width: 400 })] });
        put(harness.monkey, { x: 500 + ARRIVED, y: 280 - 35 });
        harness.frame(30);
        // He slides by a hair as he settles: only a fixed place is at the limit itself.
        vi.spyOn(harness.monkey, 'position', 'get').mockReturnValue({
            ...harness.monkey.position,
            x: 500 + ARRIVED,
        });
        const stepDown = vi.spyOn(harness.world, 'stepDown');
        harness.ask({ type: 'go', to: { x: 500 }, pace: 'chase' });
        harness.frame(60);
        expect(stepDown).toHaveBeenCalled();
    });

    it('goes down from where he is, running', () => {
        expect(levels('run', 380)).toEqual([280, 460, 700]);
    });

    it('goes down once he is 10 px from it, where he stops', () => {
        const harness = setup({ specs: [spec(1, 500, 300, { width: 400 })] });
        const { monkey, motor, ask, frame } = harness;
        put(monkey, { x: 490, y: 280 - 35 });
        frame(30);
        put(monkey, { x: 490, y: monkey.position.y });
        const { outcomes } = ask({ type: 'go', to: { x: 500 }, pace: 'run' });
        frame();
        put(monkey, { x: 490, y: monkey.position.y });
        motor.step(1);
        expect(monkey.leaving).toBe(true);
        frame(120);
        expect(outcomes).toEqual(['done']);
        expect(monkey.onFloor).toBe(true);
    });

    it.each([
        ['on its other side', 380, 900, 687],
        ['right over it', 500, 500, 500],
    ])('stays up there when told so, %s', (_, from, to, end) => {
        const harness = setup({
            specs: [spec(1, 500, 300, { width: 400 })],
            bounds: { width: 1000, floor: 700 },
        });
        const { monkey, frame, carryOut } = harness;
        put(monkey, { x: from, y: 280 - 35 });
        frame(30);
        const request = { type: 'go', to: { x: to }, pace: 'chase' } as const;
        expect(carryOut({ ...request, stays: true })).toEqual(['done']);
        // Nothing is left to call him back there once he is pushed.
        expect(monkey.destination).toBeUndefined();
        frame(60);
        expect(monkey.grounded).toBe(true);
        expect(monkey.onFloor).toBe(false);
        expect(Math.abs(monkey.position.x - end)).toBeLessThanOrEqual(ARRIVED);
    });

    // With no way down, he goes a line at a time.
    it.each([
        ['stops at the next line when his way down failed, wary', true],
        ['goes on down when it failed, if he is not', false],
    ])('%s', (_, wary) => {
        const harness = setup({
            specs: [
                spec(1, 500, 300, { width: 400 }),
                spec(2, 500, 480, { width: 400 }),
            ],
        });
        const { world, monkey, frame, carryOut } = harness;
        put(monkey, { x: 500, y: 280 - 35 });
        frame(30);
        vi.spyOn(world.climb, 'way').mockReturnValue(undefined);
        holdCigarette(harness, () => ({ x: 520, y: 690 }));
        world.release({ x: 0, y: 0 });

        const request = { type: 'go', to: { x: 500 } } as const;
        expect(carryOut(wary ? { ...request, wary: true } : request)).toEqual([
            wary ? 'failed' : 'done',
        ]);
        expect(monkey.onFloor).toBe(!wary);
        expect(monkey.destination).toBeUndefined();
    });

    it('leaves the loose piece he stands on too', () => {
        const harness = setup({
            specs: [
                spec(1, 500, 300, { width: 400 }),
                spec(2, 500, 260, { width: 80 }),
            ],
        });
        const { world, monkey, frame, carryOut } = harness;
        loosen(world, 2);
        put(monkey, { x: 500, y: 240 - 35 });
        frame(60);
        expect(monkey.grounded).toBe(true);

        expect(carryOut({ type: 'go', to: { x: 500 } })).toEqual(['done']);
        expect(monkey.onFloor).toBe(true);
    });
});

describe('walking to his cigarette, wary of what he meets', () => {
    const wary = { type: 'go', to: { x: 900 }, wary: true } as const;
    // His cigarette lies at the far side, past a loose block whose near edge is at 550.
    const onHisWay = (): Harness => {
        const harness = setup({
            specs: [spec(1, 600, 680)],
            loose: [1],
            monkeyAt: 300,
        });
        holdCigarette(harness, () => ({ x: 900, y: 680 }));
        harness.world.release({ x: 0, y: 0 });
        harness.frame(5);
        return harness;
    };

    it('ends as soon as he touches a piece, before he pushes it', () => {
        const { world, monkey, motor, ask, until } = onHisWay();
        const { outcomes } = ask(wary);
        until(() => outcomes.length > 0);

        expect(outcomes).toEqual(['done']);
        expect(monkey.position.x).toBeGreaterThan(520);
        expect(world.piece(1)?.position.x).toBeCloseTo(600, 0);
        expect(monkey.destination).toBeUndefined();
        expect(motor.busy).toBe(false);
    });

    it('ends as soon as the visitor takes the cigarette', () => {
        const { world, monkey, ask, frame } = onHisWay();
        const { outcomes } = ask(wary);
        frame(10);
        expect(outcomes).toEqual([]);

        world.grab(CIGARETTE, cigaretteAt(world));
        frame();

        expect(outcomes).toEqual(['done']);
        expect(monkey.position.x).toBeLessThan(400);
        expect(monkey.destination).toBeUndefined();
    });

    it('goes on after the visitor’s hand past a piece, until it lets go of the cigarette', () => {
        const harness = setup({
            specs: [spec(1, 400, 680, { width: 20 })],
            loose: [1],
            monkeyAt: 300,
        });
        const { world, monkey, ask, frame } = harness;
        holdCigarette(harness, () => ({ x: 900, y: 500 }));
        const { outcomes } = ask(wary);
        frame(60);
        expect(world.inHisWay()).toEqual([]);
        expect(outcomes).toEqual([]);
        expect(monkey.position.x).toBeGreaterThan(400);

        world.release({ x: 0, y: 0 });
        frame();
        expect(outcomes).toEqual(['done']);
    });

    it('ends each time the visitor takes him, not while he is held', () => {
        const { world, monkey, ask, frame } = setup();
        const asked = (): readonly unknown[] => ask(wary).outcomes;
        const first = asked();
        frame(10);
        expect(first).toEqual([]);

        world.grab(MONKEY, monkey.position);
        frame();
        expect(first).toEqual(['done']);
        expect(monkey.destination).toBeUndefined();

        const inHand = asked();
        frame(10);
        expect(inHand).toEqual([]);
        world.release({ x: 0, y: 0 });
        frame(10);
        expect(inHand).toEqual([]);
        world.grab(MONKEY, monkey.position);
        frame();
        expect(inHand).toEqual(['done']);
    });

    it('goes on as he hangs on his way down, and ends once he hangs within an arm of it', () => {
        const harness = setup({ specs: [spec(1, 500, 300, { width: 400 })] });
        const { world, monkey, ask, frame } = harness;
        holdCigarette(harness, () => ({ x: 500, y: 262 }));
        world.release({ x: 0, y: 0 });
        frame(60);
        const { x, y } = cigaretteAt(world);
        const hangingAt = (away: number): readonly unknown[] => {
            put(monkey, { x: x - away, y: y + 40 });
            monkey.hang(true);
            const { outcomes } = ask(wary);
            frame();
            return outcomes;
        };

        expect(hangingAt(61)).toEqual([]);
        expect(hangingAt(60)).toEqual(['done']);
        expect(monkey.destination).toBeUndefined();
    });

    it.each([120, -120])(
        'ends up on the piece where it lies, %i px along it, once it is at arm’s length',
        (away) => {
            for (const through of [undefined, true]) {
                const harness = setup({
                    specs: [spec(1, 500, 300, { width: 400 })],
                });
                const { world, monkey, ask, frame, carryOut } = harness;
                holdCigarette(harness, () => ({ x: 500, y: 262 }));
                world.release({ x: 0, y: 0 });
                put(monkey, { x: 500 - away, y: 280 - 35 });
                frame(60);
                const { x } = cigaretteAt(world);
                const { outcomes } = ask({ ...wary, to: { x }, through });
                expect(outcomes).toEqual([]);
                for (let i = 0; i < 120 && outcomes.length === 0; i++) {
                    frame();
                    expect(monkey.soles.y).toBeCloseTo(280, 0);
                }

                expect(outcomes).toEqual(['done']);
                expect(Math.abs(monkey.position.x - x)).toBeGreaterThan(50);
                expect(carryOut({ type: 'pickup' })).toEqual(['done']);
            }
        },
    );

    it('is at arm’s length up to 60 px, to the pixel', () => {
        const from = (away: number): readonly unknown[] => {
            const harness = setup({
                specs: [spec(1, 500, 300, { width: 400 })],
            });
            const { world, monkey, ask, frame } = harness;
            holdCigarette(harness, () => ({ x: 500, y: 262 }));
            world.release({ x: 0, y: 0 });
            put(monkey, { x: 400, y: 280 - 35 });
            frame(60);
            const { x } = cigaretteAt(world);
            put(monkey, { x: x - away, y: monkey.position.y });
            const { outcomes } = ask({ ...wary, to: { x } });
            return outcomes;
        };
        expect(from(60)).toEqual(['done']);
        expect(from(60.5)).toEqual([]);
    });

    it('ends up there once it has him go away from it, taken from the floor on his way', () => {
        const at = (away: number, x: number): number => {
            const harness = setup({
                specs: [spec(1, 500, 300, { width: 600 })],
            });
            const { world, monkey, ask, frame } = harness;
            holdCigarette(harness, () => ({ x: 500, y: 262 }));
            world.release({ x: 0, y: 0 });
            put(monkey, { x: 500 + away, y: 280 - 35 });
            frame(60);
            const from = monkey.position.x;
            const { outcomes } = ask({ ...wary, to: { x } });
            frame(3);
            expect(outcomes).toEqual(['done']);
            frame(60);
            expect(monkey.soles.y).toBeCloseTo(280, 0);
            return Math.abs(monkey.position.x - from);
        };
        expect(at(100, 750)).toBeLessThan(10);
        expect(at(-100, 250)).toBeLessThan(10);
    });

    it('is any walk otherwise: it gets there, or not', () => {
        const free = setup();
        expect(free.carryOut({ ...wary, to: { x: 600 } })).toEqual(['done']);

        // A pinned block 60 px thick, from the floor up.
        const { carryOut } = setup({
            specs: [spec(1, 600, 600, { height: 200 })],
            monkeyAt: 300,
        });
        expect(carryOut(wary)).toEqual(['failed']);
    });
});

describe('walking in zero gravity', () => {
    it('swims to a spot on the way he is asked, at his own height', () => {
        const { monkey, carryOut } = floating(pieces);
        const y = monkey.position.y;

        const walk = carryOut({ type: 'go', to: { x: 700 } });

        expect(walk).toEqual(['done']);
        expect(Math.abs(monkey.position.x - 700)).toBeLessThanOrEqual(10);
        expect(Math.abs(monkey.position.y - y)).toBeLessThan(40);
    });

    it('swims at 0.6 of his pace: 3.9 px per step at a run', () => {
        const harness = floating([spec(1, 600, 300)]);
        put(harness.monkey, { x: 100, y: 400 });
        const walk = harness.ask({ type: 'go', to: { x: 900 }, pace: 'run' });
        const from = harness.monkey.position;

        harness.frame(60);

        expect(walk.outcomes).toEqual([]);
        expect((harness.monkey.position.x - from.x) / 60).toBeCloseTo(3.9, 1);
    });

    it('still stops at a pinned piece when he walks without carrying', () => {
        const harness = floating([
            spec(1, 600, 300),
            spec(3, 470, 350, { width: 40, height: 700 }),
        ]);
        harness.world.restore(3);
        harness.frame(2);

        const walk = harness.carryOut({ type: 'go', to: { x: 700 } }, 3000);

        expect(walk).toEqual(['failed']);
    });
});

describe('retargeting', () => {
    it('is needed for a target that moved by more than 8 px', () => {
        expect(retargets(500, 508)).toBe(false);
        expect(retargets(500, 492)).toBe(false);
        expect(retargets(500, 508.5)).toBe(true);
        expect(retargets(500, 491.5)).toBe(true);
        expect(retargets(500, 500)).toBe(false);
    });
});

describe('standing', () => {
    it('stops walking, and ends once he is upright on his feet', () => {
        const { monkey, ask, frame } = setup();
        ask({ type: 'go', to: { x: 800 } });
        frame(10);

        const stand = ask({ type: 'stand' });
        expect(monkey.destination).toBeUndefined();
        frame(60);

        expect(stand.outcomes).toEqual(['done']);
    });

    it('is done at once when he is already on his feet and straight', () => {
        const { ask } = setup();

        const stand = ask({ type: 'stand' });

        expect(stand.outcomes).toEqual(['done']);
    });

    it('waits until he is straight: within 0.05 rad', () => {
        const { monkey, ask, motor } = setup();
        Body.setAngle(monkey.body, 0.05);
        const stand = ask({ type: 'stand' });
        expect(stand.outcomes).toEqual([]);

        Body.setAngle(monkey.body, 0.0499);
        motor.step(STEP);

        expect(stand.outcomes).toEqual(['done']);
    });

    it('waits until he is straight on the other side too', () => {
        const { monkey, ask, motor } = setup();
        Body.setAngle(monkey.body, -0.3);
        const stand = ask({ type: 'stand' });

        motor.step(STEP);

        expect(stand.outcomes).toEqual([]);
    });

    it('waits until he is on his feet', () => {
        const { monkey, ask, motor } = setup();
        put(monkey, { x: 300, y: 300 }, { x: 0, y: 5 });
        const stand = ask({ type: 'stand' });

        motor.step(STEP);

        expect(stand.outcomes).toEqual([]);
    });

    it('waits until the visitor lets go of him', () => {
        const { world, ask, motor } = setup();
        world.grab(MONKEY, { x: 300, y: 665 });
        const stand = ask({ type: 'stand' });
        motor.step(STEP);
        expect(stand.outcomes).toEqual([]);

        world.release({ x: 0, y: 0 });
        motor.step(STEP);

        expect(stand.outcomes).toEqual(['done']);
    });

    it('fails once gravity goes off while he is in the air: nothing brings him down', () => {
        const { world, monkey, ask, motor } = setup();
        put(monkey, { x: 300, y: 300 }, { x: 0, y: 5 });
        const stand = ask({ type: 'stand' });
        expect(stand.outcomes).toEqual([]);

        world.setZeroGravity(true);
        motor.step(STEP);

        expect(stand.outcomes).toEqual(['failed']);
    });

    it('is done in zero gravity too when he is on his feet', () => {
        const { world, ask } = setup();
        world.setZeroGravity(true);

        expect(ask({ type: 'stand' }).outcomes).toEqual(['done']);
    });

    it('waits for the visitor in zero gravity too', () => {
        const { world, monkey, ask, motor } = setup();
        put(monkey, { x: 300, y: 300 });
        world.setZeroGravity(true);
        world.grab(MONKEY, { x: 300, y: 300 });
        const stand = ask({ type: 'stand' });
        expect(stand.outcomes).toEqual([]);

        world.release({ x: 0, y: 0 });
        motor.step(STEP);

        expect(stand.outcomes).toEqual(['failed']);
    });

    it('can be cut short', () => {
        const { monkey, ask, frame, motor } = setup();
        Body.setAngle(monkey.body, 0.5);
        const stand = ask({ type: 'stand' });

        stand.task.cancel();
        frame(60);

        expect(stand.outcomes).toEqual([]);
        expect(motor.busy).toBe(false);
    });
});

describe('walking twice as big', () => {
    it('is twice as fast, and ends within 20 px of the spot', () => {
        const { monkey, carryOut } = setup({ bounds: TWICE });
        const walked = [undefined, TWICE].map((bounds) => {
            const harness = setup({ ...(bounds && { bounds }) });
            harness.ask({ type: 'go', to: { x: 900 } });
            harness.frame(10);
            return harness.monkey.position.x - 300;
        }) as [number, number];
        expect(walked[1] / walked[0]).toBeCloseTo(2, 0);
        expect(carryOut({ type: 'go', to: { x: 1200 } })).toEqual(['done']);
        expect(1200 - monkey.position.x).toBeLessThanOrEqual(20);
        expect(1200 - monkey.position.x).toBeGreaterThan(10);
    });

    it('stops where he is whole in the page', () => {
        const { monkey, ask, frame } = setup({ bounds: TWICE });
        const goTo = vi.spyOn(monkey, 'goTo');
        for (const x of [0, 2000]) {
            ask({ type: 'go', to: { x } });
            frame();
        }
        expect(goTo.mock.calls.map(([x]) => x)).toEqual([40, 1960]);
    });

    it('swims so too', () => {
        const swims = (y: number): number | undefined => {
            const harness = setup({
                specs: twice([spec(1, 500, 300)]),
                bounds: TWICE,
                loose: [1],
            });
            const { world, monkey, ask, frame } = harness;
            world.setZeroGravity(true);
            lay(world, 1, { x: 1000, y });
            const goTo = vi.spyOn(monkey, 'goTo');
            ask({ type: 'carry', piece: 1 });
            frame();
            return goTo.mock.lastCall?.[2];
        };
        expect(swims(45)).toBe(70);
        expect(swims(1355)).toBe(1330);
    });

    it('has his cigarette at hand up there from twice as far', () => {
        const from = (away: number): readonly unknown[] => {
            const harness = setup({
                specs: twice([spec(1, 500, 300, { width: 400 })]),
                bounds: TWICE,
            });
            const { world, monkey, ask, frame } = harness;
            holdCigarette(harness, () => ({ x: 1000, y: 530 }));
            world.release({ x: 0, y: 0 });
            put(monkey, { x: 800, y: 560 - 70 });
            frame(60);
            const { x } = cigaretteAt(world);
            put(monkey, { x: x - away, y: monkey.position.y });
            return ask({ type: 'go', to: { x }, wary: true }).outcomes;
        };
        expect(from(120)).toEqual(['done']);
        expect(from(121)).toEqual([]);
    });
});
