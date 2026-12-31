import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { Hands } from '../../../../assets/game/motor/hands';
import { sway } from '../../../../assets/game/motor/stack';
import { MONKEY, STEP } from '../../../../assets/game/physics/world';
import {
    carrying,
    expectOverhead,
    lifting,
    loosen,
    pieces,
    row,
    setup,
    solid,
    spec,
    taken,
    throwing,
    type Harness,
    TWICE,
    twice,
} from './motor_fixture';

describe('what he holds', () => {
    it('goes with him, wherever he walks', () => {
        const harness = carrying();

        harness.carryOut({ type: 'go', to: { x: 100 } });

        expectOverhead(harness);
    });

    it('is not his any more once the page is measured again: the pose and the request end', () => {
        const harness = carrying();
        expect(harness.last().pose).toBe('carry');

        harness.rebuild();
        harness.frame(2);

        expect(harness.last().pose).toBe('stand');
        const place = harness.ask({ type: 'place', piece: 1 });
        harness.frame();
        expect(place.outcomes).toEqual(['failed']);
    });

    it('is done at once for the piece he already holds, and fails for another: his hands are full', () => {
        const harness = carrying({
            specs: [...pieces, spec(3, 800, 680)],
            loose: [1, 3],
        });

        const same = harness.ask({ type: 'carry', piece: 1 });
        const other = harness.ask({ type: 'carry', piece: 3 });
        harness.frame();

        expect(same.outcomes).toEqual(['done']);
        expect(other.outcomes).toEqual(['failed']);
        expect(harness.world.piece(3)?.taken).toBe(false);
    });
});

describe('what his hands are on', () => {
    const hows = ({ last }: Harness): (string | undefined)[] =>
        (last().loads ?? []).map(({ how }) => how);

    it('is what he holds, where it is in that frame', () => {
        const harness = carrying();
        harness.frame(40);

        const [load, ...others] = harness.last().loads ?? [];
        expect(others).toEqual([]);
        expect(load).toMatchObject({ width: 100, height: 40, how: 'holds' });
        expect(load?.x).toBeCloseTo(0, 0);
        expect(load?.y).toBeCloseTo(-52, 0);
    });

    it('is the piece he goes for once he is near, then has, then holds', () => {
        const harness = setup({ specs: pieces, loose: [1] });
        const { outcomes } = harness.ask({ type: 'carry', piece: 1 });
        const seen: string[] = [];
        let from = 0;
        harness.until(() => {
            const [how = 'none'] = hows(harness);
            if (seen.at(-1) !== how) {
                seen.push(how);
                if (how === 'takes') {
                    from = harness.at(1).x - harness.monkey.position.x;
                }
            }
            return outcomes.length > 0;
        });
        harness.frame(20);

        expect([...seen, ...hows(harness)]).toEqual([
            'none',
            'takes',
            'moves',
            'holds',
        ]);
        // Their edges are 26 px apart: half of 100 and of 40, and that.
        expect(from).toBeLessThanOrEqual(96);
        expect(from).toBeGreaterThan(88);
    });

    it('is what he let go of, for a quarter of a second', () => {
        const { harness, outcomes } = throwing(560);
        const gone: (number | undefined)[] = [];
        harness.until(() => outcomes.length > 0);
        harness.until(() => {
            gone.push(harness.last().loads?.[0]?.gone);
            return harness.last().loads === undefined;
        }, 60);

        const told = gone.filter((part) => part !== undefined);
        expect(told.length).toBeGreaterThanOrEqual(14);
        expect(told.length).toBeLessThanOrEqual(16);
        expect(told).toEqual(told.toSorted((a, b) => a - b));
        expect(told[0]).toBeLessThan(0.1);
        expect(told.at(-1)).toBeGreaterThan(0.9);
        expect(told.at(-1)).toBeLessThan(1);
    });

    it('keeps the page awake until his hands are down, and no longer', () => {
        const { harness, outcomes } = throwing(560);
        harness.until(() => outcomes.length > 0);
        expect(outcomes).toEqual(['done']);
        expect(harness.motor.busy).toBe(true);

        harness.until(() => !harness.motor.busy, 20);

        expect(harness.motor.busy).toBe(false);
        expect(harness.last().loads).toBeUndefined();
    });

    it('keeps it awake for one frame after what he goes for or moves', () => {
        const { world, monkey } = carrying();
        const hands = new Hands(
            () => world,
            () => monkey,
        );
        expect(hands.settling).toBe(false);
        const settling = (): boolean[] =>
            [STEP, STEP].map((elapsed) => {
                hands.follow(elapsed);
                return hands.settling;
            });

        hands.aim(1);
        expect(settling()).toEqual([true, false]);
        hands.hold(1, { x: 0, y: -60 }, 0);
        expect(settling()).toEqual([true, false]);
    });

    it('is over at the end of that time', () => {
        const { world, monkey } = carrying();
        const hands = new Hands(
            () => world,
            () => monkey,
        );
        world.restore(2);
        const sent = (after: number): number => {
            hands.follow(after);
            return hands.grasped.length;
        };
        world.letGo(1);
        hands.take(1);
        hands.free(1);

        expect(sent(259)).toBe(1);
        expect(sent(1)).toBe(0);
    });

    it('is nothing for what he drops, or sends without having had it', () => {
        const harness = carrying();
        harness.ask({ type: 'drop' });
        harness.frame();
        expect(harness.last().loads).toBeUndefined();

        const hands = new Hands(
            () => harness.world,
            () => harness.monkey,
        );
        hands.free(1);
        hands.follow(STEP);
        expect(hands.grasped).toEqual([]);
    });

    it('is the one he moves, then the lowest of those he has', () => {
        const harness = setup({ specs: row, loose: [1, 2, 3] });
        const hands = new Hands(
            () => harness.world,
            () => harness.monkey,
        );
        const told = (): unknown =>
            hands.grasped.map(({ id, how }) => [id, how]);
        for (const id of [1, 2]) {
            hands.take(id);
        }

        hands.follow(STEP);
        expect(told()).toEqual([[1, 'holds']]);

        hands.hold(2, { x: 0, y: -60 }, 0);
        // It is told once the frame is over, and for that frame.
        expect(told()).toEqual([[1, 'holds']]);
        hands.follow(STEP);
        expect(told()).toEqual([
            [2, 'moves'],
            [1, 'holds'],
        ]);
        hands.follow(STEP);
        expect(told()).toEqual([[1, 'holds']]);

        hands.hold(1, { x: 0, y: -52 }, 0);
        hands.hold(2, { x: 0, y: -60 }, 0);
        hands.aim(3);
        hands.follow(STEP);
        // What is on its way up has a hand before the next one.
        expect(told()).toEqual([
            [2, 'moves'],
            [1, 'moves'],
        ]);
        hands.aim(3);
        hands.follow(STEP);
        expect(told()).toEqual([
            [3, 'takes'],
            [1, 'holds'],
        ]);

        // He has it already.
        hands.hold(1, { x: 0, y: -52 }, 0);
        hands.aim(1);
        hands.follow(STEP);
        expect(told()).toEqual([[1, 'moves']]);

        hands.hold(1, { x: 0, y: -52 }, 0);
        hands.hold(2, { x: 0, y: -60 }, 0);
        hands.follow(STEP);
        expect(told()).toEqual([
            [2, 'moves'],
            [1, 'moves'],
        ]);
    });
});

describe('planting what he holds in a side of the page', () => {
    it('is done at once: it leaves his hands for that side', () => {
        for (const [side, near] of [
            ['right', 1000],
            ['left', 0],
        ] as const) {
            const harness = carrying();
            expect(harness.carryOut({ type: 'plant', piece: 1, side })).toEqual(
                ['done'],
            );
            expect(harness.motor.carrying).toEqual([]);
            harness.frame(120);
            expect(Math.abs(harness.at(1).x - near)).toBeLessThan(100);
            expect(harness.world.piece(1)?.taken).toBe(false);
        }
    });

    it('fails for a piece he has not, and for one with no room, which he keeps', () => {
        const harness = carrying({ loose: [1, 2] });
        // In somebody's hands, but not his.
        harness.world.take(2);
        expect(
            harness.carryOut({ type: 'plant', piece: 2, side: 'left' }),
        ).toEqual(['failed']);

        const wide = carrying({
            specs: [spec(1, 600, 680, { width: 1500 })],
        });
        expect(
            wide.carryOut({ type: 'plant', piece: 1, side: 'left' }),
        ).toEqual(['failed']);
        expect(wide.motor.carrying).toEqual([1]);
    });
});

it('keeps what he holds overhead when the visitor picks him up', () => {
    const harness = carrying();

    harness.world.grab(MONKEY, harness.monkey.position);
    harness.frame(3);

    expect(harness.motor.carrying).toEqual([1]);
    expectOverhead(harness);
});

describe('stopping while carrying', () => {
    it('keeps the piece in his hands', () => {
        const harness = carrying();

        const stop = harness.ask({ type: 'stop' });
        harness.frame();

        expect(stop.outcomes).toEqual(['done']);
        expect(harness.world.piece(1)?.taken).toBe(true);
        expect(harness.last().pose).toBe('carry');
    });
});

describe('dropping a piece', () => {
    it('lets the piece he holds fall, and ends at once', () => {
        const harness = carrying();

        const drop = harness.ask({ type: 'drop' });
        expect(drop.outcomes).toEqual(['done']);
        expect(harness.motor.carrying).toEqual([]);
        harness.frame();
        expect(harness.last().pose).toBe('stand');
        expect(harness.world.piece(1)?.taken).toBe(false);
        // Out from under it, so that it falls to the floor.
        Body.setPosition(harness.monkey.body, { x: 100, y: 665 });
        harness.frame(120);

        expect(harness.at(1).y).toBeGreaterThan(640);
        expect(harness.world.piece(1)?.pinned).toBe(false);
    });

    it('falls past him without a blow, however large it is', () => {
        const board = spec(1, 600, 600, { width: 360, height: 180 });
        const harness = setup({ specs: [board], loose: [1] });
        const carry = harness.carryOut({ type: 'carry', piece: 1 });
        harness.frame(30);
        const { y } = harness.monkey.position;

        harness.ask({ type: 'drop' });
        let moved = 0;
        for (let i = 0; i < 95; i++) {
            harness.frame();
            moved = Math.max(moved, Math.abs(harness.monkey.position.y - y));
        }

        expect(carry).toEqual(['done']);
        expect(moved).toBeLessThan(2);
        expect(harness.heard('monkey.hit')).toEqual([]);
        expect(harness.at(1).y).toBeGreaterThan(600);
    });

    it('is nothing when he holds nothing', () => {
        const { ask, frame, last } = setup({ specs: pieces });

        const drop = ask({ type: 'drop' });
        frame();

        expect(drop.outcomes).toEqual(['done']);
        expect(last().pose).toBe('stand');
    });
});

describe('a stack', () => {
    const stacked = (count = 3): Harness => {
        const harness = setup({ specs: row, loose: [1, 2, 3] });
        harness.carryOut({
            type: 'scoop',
            pieces: [1, 2, 3].slice(0, count),
            pace: 'run',
        });
        return harness;
    };

    it('sways: the top one leans further than the one under it', () => {
        const harness = stacked();
        const lean = [0, 0, 0];

        for (let i = 0; i < 60; i++) {
            harness.frame();
            for (const level of [0, 1, 2]) {
                lean[level] = Math.max(
                    lean[level] ?? 0,
                    harness.at(level + 1).x - harness.monkey.position.x,
                );
            }
        }

        expect(lean[0]).toBeCloseTo(0);
        expect(lean[1]).toBeCloseTo(0.9, 1);
        expect(lean[2]).toBeCloseTo(3.6, 1);
        expect(harness.world.piece(3)?.angle).not.toBe(0);
    });

    it('leans as far as the time says, each piece by its place', () => {
        const { world, monkey } = setup({ specs: row, loose: [1, 2] });
        const hands = new Hands(
            () => world,
            () => monkey,
        );
        hands.take(1);
        hands.take(2);
        hands.settle();

        hands.follow(60);
        hands.follow(40);

        const { x, angle } = sway(1, 100, 1);
        const top = world.piece(2);
        expect(top?.position.x).toBeCloseTo(monkey.position.x + x, 6);
        expect(top?.angle).toBeCloseTo(angle, 6);
    });

    it('stays out of his way for as long as he walks through the pieces', () => {
        const harness = stacked(2);
        const { outcomes } = harness.ask({
            type: 'go',
            to: { x: 100 },
            through: true,
        });
        Body.setVelocity(harness.monkey.body, { x: -8, y: -14 });
        harness.frame(2);
        expect(taken(harness)).toEqual([false, false, false]);

        // Far from them, and still on his way.
        harness.until(() => harness.monkey.position.x < 200);

        expect(outcomes).toEqual([]);
        expect(solid(harness.monkey)).toBe(false);
    });

    it('is dealt from the top, each piece leaving the others where they are', () => {
        const harness = stacked();
        const bottom = harness.at(1).y;

        harness.ask({ type: 'send', pieces: [3, 2], path: 'disc', gap: 0 });
        harness.frame();

        expect(harness.motor.carrying).toEqual([1]);
        expect(harness.world.flying).toEqual([3, 2]);
        expect(harness.at(1).y).toBeCloseTo(bottom, 0);
    });

    it('is put home from the top by hand', () => {
        const harness = stacked();

        expect(harness.carryOut({ type: 'place', piece: 3 })).toEqual(['done']);

        expect(harness.world.piece(3)?.pinned).toBe(true);
        expect(harness.motor.carrying).toEqual([1, 2]);
    });

    it('falls whole when he drops it', () => {
        const harness = stacked();

        harness.ask({ type: 'drop' });

        expect(taken(harness)).toEqual([false, false, false]);
        expect(harness.motor.carrying).toEqual([]);
    });

    it('spills when the visitor takes him in hand, without a blow to him', () => {
        const harness = stacked();

        harness.world.grab(MONKEY, harness.monkey.position);
        harness.frame();

        expect(taken(harness)).toEqual([false, false, false]);
        expect(harness.motor.carrying).toEqual([]);
        expect(harness.last().pose).not.toBe('carry');
        expect(solid(harness.monkey)).toBe(false);
        harness.world.release({ x: 0, y: 0 });
        Body.setPosition(harness.monkey.body, { x: 100, y: 665 });
        harness.frame(2);
        expect(solid(harness.monkey)).toBe(true);
        expect(harness.heard('monkey.hit')).toEqual([]);
    });

    it('spills when something sends him tumbling, whatever he was doing', () => {
        const harness = stacked(2);
        harness.ask({ type: 'go', to: { x: 900 } });
        harness.frame(2);
        expect(harness.motor.carrying).toEqual([1, 2]);

        Body.setVelocity(harness.monkey.body, { x: 8, y: -14 });
        harness.frame(2);

        expect(harness.motor.carrying).toEqual([]);
        // The walk goes on, through what he dropped.
        expect(solid(harness.monkey)).toBe(false);
        expect(harness.motor.busy).toBe(true);
    });

    it('is only for two pieces or more: he holds on to one', () => {
        const harness = stacked(1);

        harness.world.grab(MONKEY, harness.monkey.position);
        harness.frame(3);

        expect(harness.motor.carrying).toEqual([1]);
    });

    it('is not his any more once the page is measured again', () => {
        const harness = stacked();

        harness.rebuild();
        harness.frame();

        expect(harness.motor.carrying).toEqual([]);
    });
});

describe('the page measured again while he carries', () => {
    it('does not make a carry of a piece he no longer holds', () => {
        const { harness, outcomes } = lifting();
        harness.motor.step(100);

        harness.rebuild();
        harness.frame(40);

        expect(outcomes).toEqual(['failed']);
        expect(harness.last().pose).toBe('stand');
    });

    it('does not put back a piece the visitor freed since, nor say it was restored', () => {
        const { harness, outcomes } = throwing(595);
        harness.motor.step(100);
        const restored = (): number => harness.heard('item.restored').length;
        const before = restored();

        harness.rebuild();
        loosen(harness.world, 1);
        harness.frame(40);

        expect(outcomes).toEqual(['failed']);
        expect(restored()).toBe(before);
        expect(harness.world.piece(1)?.pinned).toBe(false);
    });
});

describe('the page measured again on the frame a tween ends', () => {
    it('does not put back a piece the visitor freed since', () => {
        const { harness, outcomes } = throwing(595);
        harness.motor.step(100);
        harness.rebuild();
        loosen(harness.world, 1);

        harness.world.step(STEP);
        harness.motor.step(400);
        harness.frame(40);

        expect(outcomes).toEqual(['failed']);
        expect(harness.world.piece(1)?.pinned).toBe(false);
    });

    it('does not answer done for a piece he no longer holds', () => {
        const { harness, outcomes } = lifting();
        harness.motor.step(100);
        harness.rebuild();

        harness.world.step(STEP);
        harness.motor.step(400);
        harness.frame(40);

        expect(outcomes).toEqual(['failed']);
    });
});

it('is as high over him when he is twice as big', () => {
    const { ask, at, monkey, until, frame } = setup({
        specs: twice(pieces),
        bounds: TWICE,
        monkeyAt: 1060,
        loose: [1],
    });
    const { outcomes } = ask({ type: 'carry', piece: 1 });
    until(() => outcomes.length > 0);
    frame();
    expect(outcomes).toEqual(['done']);
    expect(at(1).x).toBeCloseTo(monkey.position.x, 0);
    expect(monkey.position.y - at(1).y).toBeCloseTo(104, 0);
});
