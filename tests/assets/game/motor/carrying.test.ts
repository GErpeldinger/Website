import { Body } from 'matter-js';
import { describe, expect, it, vi, type Mock } from 'vitest';
import { sideOf } from '../../../../assets/game/motor/carrying';
import type { Outcome } from '../../../../assets/game/ports/motor';
import {
    BESIDE,
    carrying,
    expectOverhead,
    floating,
    lay,
    lifting,
    pieces,
    put,
    setup,
    spec,
    throwing,
    type Harness,
    TWICE,
    twice,
} from './motor_fixture';

describe('carrying a piece', () => {
    it('walks up to it, lifts it over his head, and ends', () => {
        const harness = setup({ specs: pieces, loose: [1] });

        const carry = harness.carryOut({ type: 'carry', piece: 1 });

        expect(carry).toEqual(['done']);
        expect(harness.world.piece(1)?.taken).toBe(true);
        harness.frame();
        expect(harness.last().pose).toBe('carry');
        expectOverhead(harness);
    });

    it.each([
        ['left', 300, 1],
        ['right', 900, -1],
    ])(
        'stops beside it, on the %s he came from, and does not push it',
        (_side, monkeyAt, way) => {
            const harness = setup({ specs: pieces, monkeyAt, loose: [1] });
            const before = harness.at(1).x;

            harness.ask({ type: 'carry', piece: 1 });
            harness.until(() => harness.world.piece(1)?.taken === true);

            // The piece is 100 wide and he is 40: their centres are 70 px apart, give or take the
            // 10 px of his arrival.
            const gap = way * (before - harness.monkey.position.x);
            expect(gap).toBeGreaterThanOrEqual(60);
            expect(gap).toBeLessThanOrEqual(80);
        },
    );

    it.each([1, 2])(
        'holds out a hand to it from 26 of his own px of it, at %i times his size',
        (scale) => {
            const at = (gap: number): string | undefined => {
                const harness = setup({
                    specs: scale === 2 ? twice(pieces) : pieces,
                    ...(scale === 2 && { bounds: TWICE }),
                    loose: [1],
                });
                const piece = harness.world.piece(1);
                put(harness.monkey, {
                    x:
                        harness.at(1).x -
                        ((piece?.width ?? 0) + 40 * scale) / 2 -
                        gap * scale,
                    y: harness.monkey.position.y,
                });
                harness.ask({ type: 'carry', piece: 1 });
                harness.motor.step(0);
                return harness.last().loads?.[0]?.how;
            };

            expect(at(26)).toBe('takes');
            expect(at(26.1)).toBeUndefined();
        },
    );

    it('lifts it in a quarter of a second, easing in and out', () => {
        const { harness, outcomes } = lifting();
        const start = harness.at(1);
        const monkey = harness.monkey.position;
        expect(harness.world.piece(1)?.taken).toBe(true);
        expect(start.y).toBeGreaterThan(660);

        harness.motor.step(125);
        const middle = harness.at(1);
        harness.motor.step(124);
        expect(outcomes).toEqual([]);
        harness.motor.step(1);
        const end = harness.at(1);

        expect(outcomes).toEqual(['done']);
        expect(middle.y).toBeCloseTo((start.y + (monkey.y - 52)) / 2, 0);
        expect(middle.x).toBeCloseTo((start.x + monkey.x) / 2, 0);
        expect(end.y).toBeCloseTo(monkey.y - 52, 5);
        expect(end.x).toBeCloseTo(monkey.x, 5);
    });

    it('runs when it is told to', () => {
        const harness = setup({ specs: pieces, loose: [1] });
        const goTo = vi.spyOn(harness.monkey, 'goTo');

        harness.ask({ type: 'carry', piece: 1, pace: 'run' });

        expect(goTo).toHaveBeenCalledWith(expect.any(Number), 6.5, 665);
    });

    // Lies on the floor, turned by `angle`.
    const lean = (angle: number): Harness => {
        const harness = setup({ specs: pieces, loose: [1] });
        lay(harness.world, 1, harness.at(1), angle);
        return harness;
    };

    it.each([
        ['to the left', 2 * Math.PI + 1.5, 1.5],
        ['to the right', 2 * Math.PI - 1.5, -1.5],
    ])(
        'turns it upright the short way as he lifts it (%s)',
        (_way, lying, short) => {
            const harness = lean(lying);
            const angles: number[] = [];

            const { outcomes } = harness.ask({ type: 'carry', piece: 1 });
            harness.until(() => {
                const piece = harness.world.piece(1);
                if (piece?.taken) {
                    angles.push(piece.angle * Math.sign(short));
                }
                return outcomes.length > 0;
            });

            expect(outcomes).toEqual(['done']);
            // It settled on the floor a little on the way to him.
            expect(angles[0]).toBeGreaterThan(1);
            expect(angles[0]).toBeLessThan(Math.PI);
            expect(angles).toEqual(angles.toSorted((a, b) => b - a));
            expect(harness.world.piece(1)?.angle).toBe(0);
        },
    );

    it('holds it upright when the lift is cut short', () => {
        const harness = lean(1.5);
        const { task } = harness.ask({ type: 'carry', piece: 1 });
        harness.until(() => harness.motor.carrying.length > 0);
        harness.frame(2);
        expect(harness.world.piece(1)?.angle).not.toBe(0);

        task.cancel();
        harness.frame();

        expect(harness.world.piece(1)?.angle).toBe(0);
    });

    it('fails for a piece that is unknown, and for one that is pinned', () => {
        const { ask, frame } = setup({ specs: pieces });

        const pinned = ask({ type: 'carry', piece: 2 });
        const unknown = ask({ type: 'carry', piece: 9 });
        frame();

        expect(pinned.outcomes).toEqual(['failed']);
        expect(unknown.outcomes).toEqual(['failed']);
    });

    it('fails for a piece the visitor holds, and for one already taken', () => {
        const held = setup({ specs: pieces });
        held.world.grab(2, { x: 200, y: 300 });
        const byHand = held.ask({ type: 'carry', piece: 2 });
        held.frame();
        expect(byHand.outcomes).toEqual(['failed']);

        const taken = setup({ specs: pieces, loose: [1] });
        taken.world.take(1);
        const gone = taken.ask({ type: 'carry', piece: 1 });
        taken.frame();
        expect(gone.outcomes).toEqual(['failed']);
    });

    it('fails when the visitor takes the piece while he walks to it', () => {
        const harness = setup({ specs: pieces, loose: [1] });
        const carry = harness.ask({ type: 'carry', piece: 1 });
        harness.frame(10);

        harness.world.grab(1, { x: 600, y: 680 });
        harness.frame(2);

        expect(carry.outcomes).toEqual(['failed']);
        expect(harness.monkey.destination).toBeUndefined();
    });

    it('fails when the way to it is blocked, and stops', () => {
        const harness = setup({ specs: pieces, loose: [1] });
        vi.spyOn(harness.monkey, 'blocked', 'get').mockReturnValue(true);

        const carry = harness.ask({ type: 'carry', piece: 1 });
        harness.frame(2);

        expect(carry.outcomes).toEqual(['failed']);
        expect(harness.monkey.destination).toBeUndefined();
        expect(harness.world.piece(1)?.taken).toBe(false);
    });

    it('is cut short on the way: he stops, and has taken nothing', () => {
        const harness = setup({ specs: pieces, loose: [1] });
        const carry = harness.ask({ type: 'carry', piece: 1 });
        harness.frame(10);

        carry.task.cancel();
        harness.frame(5);

        expect(carry.outcomes).toEqual([]);
        expect(harness.monkey.destination).toBeUndefined();
        expect(harness.world.piece(1)?.taken).toBe(false);
    });

    it('is cut short while lifting: he keeps what he took, held overhead, not frozen half way', () => {
        const { harness, task, outcomes } = lifting();
        harness.motor.step(100);

        task.cancel();
        harness.frame(2);

        expect(outcomes).toEqual([]);
        expect(harness.world.piece(1)?.taken).toBe(true);
        expectOverhead(harness);
        expect(harness.last().pose).toBe('carry');
        const again = harness.ask({ type: 'carry', piece: 1 });
        expect(again.outcomes).toEqual(['done']);
    });
});

describe('beside a piece', () => {
    it('is on its right when he is exactly where it is', () => {
        const harness = setup({ specs: pieces, loose: [1] });
        const goTo = vi.spyOn(harness.monkey, 'goTo');
        const x = harness.at(1).x;
        Body.setPosition(harness.monkey.body, { x, y: 665 });

        harness.ask({ type: 'carry', piece: 1 });

        expect(goTo.mock.calls[0]?.[0]).toBeCloseTo(x + 70, 0);
    });

    // He sets off for piece 1 from its left, and is then at its middle, a little to its right, when
    // it lies `moved` px further: where he then goes, from its middle.
    it.each([
        ['stays the side he chose when he is pushed past its middle', 0, -70],
        ['is chosen again once it moved by more than its width', 110, 70],
    ])('%s', (_what, moved, side) => {
        const harness = setup({ specs: pieces, loose: [1] });
        const { x, y } = harness.at(1);
        harness.ask({ type: 'carry', piece: 1 });
        harness.motor.step(0);

        lay(harness.world, 1, { x: x + moved, y });
        Body.setPosition(harness.monkey.body, { x: x + moved + 1, y: 665 });
        harness.motor.step(0);

        const goal = harness.monkey.destination ?? NaN;
        expect(goal - harness.at(1).x).toBeCloseTo(side, 0);
    });

    it.each([
        ['kept', 700, -1, 600],
        ['kept', 500, -1, 600],
        ['chosen again', 701, 1, 701],
        ['chosen again', 499, 1, 499],
    ])(
        'is %s for a piece 100 px wide that went from 600 to %i',
        (_what, x, side, at) => {
            expect(
                sideOf(900, { x, width: 100 }, { side: -1, at: 600 }),
            ).toEqual({ side, at });
        },
    );

    it('starts the lift from where the piece is', () => {
        const harness = setup({ specs: pieces, monkeyAt: BESIDE, loose: [1] });
        const before = harness.at(1);
        harness.ask({ type: 'carry', piece: 1 });
        harness.arrive();

        expect(harness.at(1).x).toBeCloseTo(before.x, 0);
        expect(harness.at(1).y).toBeCloseTo(before.y, 0);
    });
});

describe('putting a piece back', () => {
    it('walks to its home, throws it up there, pins it, and ends', () => {
        const harness = carrying();

        const place = harness.carryOut({ type: 'place', piece: 1 });

        expect(place).toEqual(['done']);
        expect(harness.world.piece(1)).toMatchObject({
            pinned: true,
            taken: false,
            position: { x: 600, y: 680 },
        });
        expect(Math.abs(harness.monkey.position.x - 600)).toBeLessThanOrEqual(
            10,
        );
        expect(harness.heard('item.restored')).toEqual([
            { id: 1, kind: 'block' },
        ]);
        harness.frame();
        expect(harness.last().pose).toBe('stand');
        // His hands come down.
        harness.frame(20);
        expect(harness.motor.busy).toBe(false);
    });

    it('throws it in 0.3 s, in an arc', () => {
        const { harness, outcomes } = throwing(600);
        const from = harness.at(1);

        harness.motor.step(150);
        const middle = harness.at(1);
        harness.motor.step(149);
        expect(outcomes).toEqual([]);
        harness.motor.step(1);

        expect(outcomes).toEqual(['done']);
        expect(from.y).toBeCloseTo(665 - 52, 0);
        expect(middle.x).toBeCloseTo((from.x + 600) / 2, 0);
        // Half way up the straight line to home, and the arc's 54 px above it.
        expect(middle.y).toBeCloseTo((from.y + 680) / 2 - 54, 0);
    });

    it('fails for a piece that is not the one he carries, or when he carries none', () => {
        const harness = carrying();

        const other = harness.ask({ type: 'place', piece: 2 });
        harness.frame();
        expect(other.outcomes).toEqual(['failed']);
        const unknown = harness.ask({ type: 'place', piece: 9 });
        harness.frame();
        expect(unknown.outcomes).toEqual(['failed']);
        expect(harness.world.piece(1)?.taken).toBe(true);

        const empty = setup({ specs: pieces });
        const nothing = empty.ask({ type: 'place', piece: 1 });
        empty.frame();
        expect(nothing.outcomes).toEqual(['failed']);
    });

    it('fails, keeping the piece, when the way home is blocked', () => {
        const harness = carrying();
        vi.spyOn(harness.monkey, 'blocked', 'get').mockReturnValue(true);

        const place = harness.ask({ type: 'place', piece: 1 });
        harness.frame(2);

        expect(place.outcomes).toEqual(['failed']);
        expect(harness.world.piece(1)?.taken).toBe(true);
        expect(harness.monkey.destination).toBeUndefined();
    });

    it('is cut short on the way: he stops with the piece in his hands', () => {
        const harness = carrying();
        const place = harness.ask({ type: 'place', piece: 1 });
        harness.frame(10);

        place.task.cancel();
        harness.frame(5);

        expect(place.outcomes).toEqual([]);
        expect(harness.monkey.destination).toBeUndefined();
        expect(harness.world.piece(1)?.taken).toBe(true);
        expect(harness.last().pose).toBe('carry');
    });
});

describe('putting a piece back, when things change', () => {
    it('lands the piece on its home from where he stands, a few pixels off', () => {
        const { harness, outcomes } = throwing(595);

        harness.motor.step(150);
        const middle = harness.at(1);

        expect(outcomes).toEqual([]);
        // The 5 px between him and home are covered along with the rest.
        expect(middle.x).toBeCloseTo(harness.monkey.position.x + 2.5, 0);
    });

    it('fails when the page is measured again on the way', () => {
        const harness = carrying();
        const place = harness.ask({ type: 'place', piece: 1 });
        harness.frame(2);

        harness.rebuild();
        harness.frame(2);

        expect(place.outcomes).toEqual(['failed']);
        expect(harness.last().pose).toBe('stand');
        expect(harness.monkey.destination).toBeUndefined();
    });

    it('is answered, and not cut, by a request that the piece’s landing starts', () => {
        const harness = carrying();
        const walks: Outcome[] = [];
        harness.events.on('item.restored', () => {
            harness.motor.perform(
                { type: 'go', to: { x: 100 } },
                (outcome) => walks.push(outcome),
                'body',
            );
        });
        const place = harness.ask({ type: 'place', piece: 1 });

        expect(() => {
            harness.until(() => harness.monkey.destination === 100);
        }).not.toThrow();
        harness.until(() => walks.length > 0);

        expect(place.outcomes).toEqual(['done']);
        expect(walks).toEqual(['done']);
        expect(harness.world.piece(1)?.pinned).toBe(true);
    });
});

describe('the next piece, asked for as one is put back', () => {
    it('is carried: his hands are free by the time the piece is heard restored', () => {
        const harness = carrying({
            specs: [...pieces, spec(3, 800, 680)],
            loose: [1, 3],
        });
        let next: { outcomes: Outcome[] } | undefined;
        harness.events.on('item.restored', () => {
            next = harness.ask({ type: 'carry', piece: 3 });
        });

        const place = harness.carryOut({ type: 'place', piece: 1 });
        harness.until(() => (next?.outcomes.length ?? 0) > 0);

        expect(place).toEqual(['done']);
        expect(next?.outcomes).toEqual(['done']);
        expect(harness.world.piece(3)?.taken).toBe(true);
    });
});

// Zero gravity: he swims to the pieces, which float about, and to where he tosses them from.
describe('in zero gravity', () => {
    it('swims up beside a piece, at its height, and takes it', () => {
        const { world, monkey, at, carryOut } = floating(pieces);
        const goTo = vi.spyOn(monkey, 'goTo');
        const { y } = at(1);
        expect(y).toBeLessThan(600);

        const carry = carryOut({ type: 'carry', piece: 1 });

        expect(goTo.mock.calls[0]?.[2]).toBeCloseTo(y, 0);
        expect(carry).toEqual(['done']);
        expect(world.piece(1)?.taken).toBe(true);
    });

    it('keeps his target inside the page, whatever the piece’s height', () => {
        const high = floating(pieces);
        const goTo = vi.spyOn(high.monkey, 'goTo');

        lay(high.world, 1, { x: 600, y: -300 });
        high.ask({ type: 'carry', piece: 1 });
        expect(goTo.mock.calls[0]?.[2]).toBe(35);

        lay(high.world, 1, { x: 600, y: 900 });
        high.ask({ type: 'carry', piece: 1 });
        expect(goTo.mock.calls.at(-1)?.[2]).toBe(665);
    });

    it('turns to a new goal for a piece that rose by more than 8 px, not for less', () => {
        const harness = floating(pieces);
        const goTo = vi.spyOn(harness.monkey, 'goTo');
        const { x, y } = harness.at(1);
        harness.ask({ type: 'carry', piece: 1 });

        lay(harness.world, 1, { x, y: y - 5 });
        harness.motor.step(0);
        expect(goTo).toHaveBeenCalledTimes(1);

        lay(harness.world, 1, { x, y: y - 20 });
        harness.motor.step(0);
        expect(goTo).toHaveBeenCalledTimes(2);
    });

    it('swims to the point under the piece’s home, where he tosses it from, and puts it back', () => {
        const harness = floating(pieces);
        harness.carryOut({ type: 'carry', piece: 1 });
        const goTo = vi.spyOn(harness.monkey, 'goTo');

        const place = harness.carryOut({ type: 'place', piece: 1 });

        expect(goTo.mock.calls[0]?.[0]).toBe(600);
        expect(goTo.mock.calls[0]?.[2]).toBe(665);
        expect(place).toEqual(['done']);
        expect(harness.world.piece(1)?.pinned).toBe(true);
    });

    it('tosses a piece from just under its home when it is up in the page', () => {
        const harness = floating([spec(1, 600, 300)]);
        harness.carryOut({ type: 'carry', piece: 1 });
        const goTo = vi.spyOn(harness.monkey, 'goTo');

        const place = harness.carryOut({ type: 'place', piece: 1 });

        // His overhead piece (52 px above his centre) is at home.
        expect(goTo.mock.calls).toHaveLength(1);
        expect(goTo.mock.calls[0]?.slice(0, 3)).toEqual([600, 3, 352]);
        expect(place).toEqual(['done']);
        expect(harness.world.piece(1)?.pinned).toBe(true);
    });

    // The way near home is closed by what he cannot pass in the page: stood in for here by his
    // `blocked`, which says so for every target but the floor's.
    const closedNearHome = (harness: Harness, floorToo = false): Mock => {
        let wanted: number | undefined;
        const goTo = harness.monkey.goTo.bind(harness.monkey);
        const spy = vi
            .spyOn(harness.monkey, 'goTo')
            .mockImplementation((x, speed, y) => {
                wanted = y;
                goTo(x, speed, y);
            });
        vi.spyOn(harness.monkey, 'blocked', 'get').mockImplementation(
            () => floorToo || wanted !== 665,
        );
        return spy;
    };

    it('falls back to the floor under home when the way near it is blocked', () => {
        const harness = floating([spec(1, 600, 370)]);
        const carry = harness.carryOut({ type: 'carry', piece: 1 }, 3000);
        expect(carry).toEqual(['done']);
        const goTo = closedNearHome(harness);

        const place = harness.carryOut({ type: 'place', piece: 1 }, 3000);

        expect(goTo.mock.calls[0]?.[2]).toBe(422);
        expect(goTo.mock.calls.at(-1)?.[2]).toBe(665);
        expect(place).toEqual(['done']);
        expect(harness.world.piece(1)?.pinned).toBe(true);
    });

    it('fails to place a piece when neither way is open', () => {
        const harness = floating([spec(1, 600, 370)]);
        harness.carryOut({ type: 'carry', piece: 1 }, 3000);
        closedNearHome(harness, true);

        const place = harness.carryOut({ type: 'place', piece: 1 }, 3000);

        expect(place).toEqual(['failed']);
    });

    it('swims in front of the pinned pieces, so carrying and placing end', () => {
        // A pinned wall the whole height of the page, between him and the piece and its home.
        const harness = floating(
            [spec(1, 300, 300), spec(3, 470, 350, { width: 40, height: 700 })],
            900,
        );
        harness.world.restore(3);
        lay(harness.world, 1, { x: 600, y: 300 });
        const wall = harness.at(3);

        const carry = harness.carryOut(
            { type: 'carry', piece: 1, pace: 'run' },
            3000,
        );
        const place = harness.carryOut(
            { type: 'place', piece: 1, pace: 'run' },
            3000,
        );

        expect(carry).toEqual(['done']);
        expect(place).toEqual(['done']);
        expect(harness.world.piece(1)?.pinned).toBe(true);
        expect(harness.at(3)).toEqual(wall);
        // He crossed where the wall stands, and is not thrown out of it when the request ends.
        expect(harness.monkey.position.x).toBeLessThan(500);
        harness.frame(120);
        expect(harness.monkey.body.speed).toBeLessThan(5);
    });
});

describe('carrying a piece twice as big, for one twice as big', () => {
    const big = (): Harness =>
        setup({ specs: twice(pieces), bounds: TWICE, loose: [1] });

    it('stops beside it, their sides touching', () => {
        const harness = big();
        const before = harness.at(1).x;
        harness.ask({ type: 'carry', piece: 1 });
        harness.until(() => harness.world.piece(1)?.taken === true);

        // 140 px apart, and he is there from 20 px.
        const gap = before - harness.monkey.position.x;
        expect(gap).toBeGreaterThanOrEqual(138);
        expect(gap).toBeLessThanOrEqual(160);
    });

    it('throws it home twice as high, from under it', () => {
        const harness = big();
        harness.carryOut({ type: 'carry', piece: 1 });
        const { outcomes } = harness.ask({ type: 'place', piece: 1 });
        const from = harness.at(1).y;
        let highest = from;
        harness.until(() => {
            highest = Math.min(highest, harness.at(1).y);
            return outcomes.length > 0;
        });
        expect(outcomes).toEqual(['done']);
        expect(harness.world.allHome()).toBe(true);
        // From 104 px over his middle down to its home, 108 px over the middle of the way.
        const middle = (from + 1360) / 2;
        expect(middle - highest).toBeGreaterThan(108);
        expect(middle - highest).toBeLessThan(118);
    });

    it('is swum with to 104 px under its home where nothing weighs', () => {
        const harness = setup({
            specs: twice([spec(1, 500, 300)]),
            bounds: TWICE,
            loose: [1],
        });
        harness.carryOut({ type: 'carry', piece: 1 });
        harness.world.setZeroGravity(true);
        const goTo = vi.spyOn(harness.monkey, 'goTo');
        harness.ask({ type: 'place', piece: 1 });
        harness.frame(5);
        expect(goTo.mock.lastCall?.[2]).toBe(704);
    });
});
