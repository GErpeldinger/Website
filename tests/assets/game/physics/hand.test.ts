import { Bodies, Composite } from 'matter-js';
import { describe, expect, it, vi } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import { Hand } from '../../../../assets/game/physics/hand';
import { traitsOf } from '../../../../assets/game/physics/kinds';
import { CIGARETTE, MONKEY } from '../../../../assets/game/physics/world';
import {
    cigaretteAt,
    lay,
    loosen,
    place,
    setup,
    spec,
    withCigarette,
    withCigaretteInHand,
    withMonkey,
} from './world_fixture';

// What the visitor takes, drags and throws: a piece, the monkey or his cigarette.
describe('taking a piece', () => {
    it('refuses an unknown piece and an ungrabbable one', () => {
        const { world, events } = setup({
            specs: [
                spec(1, 500, 300, {
                    traits: traitsOf('block', { grabbable: 'false' }),
                }),
            ],
        });

        expect(world.grab(9, { x: 0, y: 0 })).toBe(false);
        expect(world.grab(1, { x: 500, y: 300 })).toBe(false);
        expect(world.holding).toBe(false);
        expect(events('item.freed')).toEqual([]);
        expect(events('item.grabbed')).toEqual([]);
    });

    it('says when it is of the name', () => {
        const { world, events } = setup({
            specs: [spec(1, 500, 300, { ofName: true })],
        });

        world.grab(1, { x: 500, y: 300 });

        expect(events('item.grabbed')).toMatchObject([{ ofName: true }]);
    });

    it('pulls its middle, wherever it is held', () => {
        const hand = new Hand({
            bounds: { width: 1000, floor: 700 },
            space: Composite.create(),
            still: { disturb: (): void => undefined },
        });
        const body = Bodies.rectangle(500, 300, 100, 40);
        const it = {
            id: 7,
            body,
            maxThrow: 10,
            released: (): void => undefined,
        };
        hand.take(it, { x: 520, y: 290 });
        hand.drag({ x: 620, y: 390 });
        expect(hand.pulling(7)).toEqual({ x: 600, y: 400 });
        expect(hand.pulling(8)).toBeUndefined();
    });

    it('holds one piece at a time, freeing it and saying so', () => {
        const { world, events } = setup({
            specs: [spec(1, 500, 300), spec(2, 200, 300)],
        });

        expect(world.grab(1, { x: 510, y: 305 })).toBe(true);
        expect(world.grab(2, { x: 200, y: 300 })).toBe(false);

        expect(world.holding).toBe(true);
        expect(events('item.freed')).toEqual([
            { id: 1, kind: 'block', by: 'grab' },
        ]);
        expect(events('item.grabbed')).toEqual([
            { id: 1, kind: 'block', at: { x: 510, y: 305 }, ofName: false },
        ]);
    });

    // The press is on the element, which is taller than a letter's body, and the piece may have
    // moved a little since.
    it.each([
        ['wide', 400, 40, 0, { x: 239, y: 0 }, { x: 241, y: 0 }],
        ['tiny', 10, 10, 0, { x: 0, y: 44 }, { x: 0, y: 46 }],
        ['upright', 400, 40, Math.PI / 2, { x: 0, y: 239 }, { x: 61, y: 0 }],
        [
            'leaning',
            400,
            40,
            Math.PI / 4,
            { x: 140, y: 140 },
            { x: 140, y: -140 },
        ],
    ])(
        'is held up to 40 px around a %s piece, and no further',
        (_, width, height, angle, near, far) => {
            const grab = (by: Point): boolean => {
                const { world } = setup({
                    specs: [spec(1, 500, 300, { width, height })],
                });
                loosen(world, 1);
                lay(world, 1, { x: 500, y: 300 }, angle);
                return world.grab(1, { x: 500 + by.x, y: 300 + by.y });
            };

            expect(grab(near)).toBe(true);
            expect(grab(far)).toBe(false);
        },
    );

    it('does not free a piece that is already loose', () => {
        const { world, events } = setup();
        loosen(world, 1);

        world.grab(1, { x: 500, y: 300 });

        expect(events('item.freed')).toHaveLength(1);
        expect(events('item.grabbed')).toHaveLength(2);
    });

    it('drags the piece after the pointer, hanging from the point it was taken by', () => {
        const { world, advance } = setup();
        world.grab(1, { x: 530, y: 300 });

        world.drag({ x: 730, y: 300 });
        advance(400);

        // The piece hangs from the point it was taken by, 30 px right of its centre: it comes
        // to rest with that point at the pointer and its centre 30 px lower.
        const placement = place(world, 1);
        expect(placement.dx).toBeGreaterThan(215);
        expect(placement.dx).toBeLessThan(245);
        expect(placement.dy).toBeGreaterThan(0);
        expect(placement.dy).toBeLessThan(45);
    });

    it.each([
        ['left', { x: -400, y: 300 }],
        ['right', { x: 1400, y: 300 }],
        ['top', { x: 500, y: -400 }],
        ['bottom', { x: 500, y: 1100 }],
    ])(
        'keeps the piece in the page when the pointer leaves it by the %s',
        (_side, to) => {
            const { world, advance } = setup();
            world.grab(1, { x: 500, y: 300 });

            world.drag(to);
            advance(120);

            const { dx, dy } = place(world, 1);
            const at = { x: 500 + dx, y: 300 + dy };
            expect(at.x).toBeGreaterThan(0);
            expect(at.x).toBeLessThan(1000);
            expect(at.y).toBeGreaterThan(0);
            expect(at.y).toBeLessThan(700);
        },
    );

    it('ignores a drag when nothing is held', () => {
        const { world, advance } = setup();

        world.drag({ x: 730, y: 300 });
        advance(5);

        expect(world.placements()).toEqual([]);
    });
});

describe('letting go of a piece', () => {
    it('throws the piece at the pointer velocity, and says how fast', () => {
        const { world, advance, events } = setup();
        loosen(world, 1, { x: 20, y: -10 });

        advance(1);

        expect(world.holding).toBe(false);
        expect(events('item.thrown')).toEqual([
            { id: 1, kind: 'block', speed: Math.hypot(20, 10) },
        ]);
        expect(events('item.dropped')).toEqual([]);
        expect(place(world, 1).dx).toBeCloseTo(20, 0);
        expect(place(world, 1).dy).toBeLessThan(-8);
    });

    it('puts the piece down when it is let go slowly', () => {
        const { world, events } = setup();
        loosen(world, 1, { x: 3, y: 0 });

        expect(events('item.dropped')).toEqual([{ id: 1, kind: 'block' }]);
        expect(events('item.thrown')).toEqual([]);
    });

    it('calls a release at 4 px per step a throw', () => {
        const { world, events } = setup();
        loosen(world, 1, { x: 0, y: 4 });

        expect(events('item.thrown')).toHaveLength(1);
    });

    it('caps the speed at 32', () => {
        const { world, events } = setup();
        loosen(world, 1, { x: 300, y: 400 });

        const [thrown] = events('item.thrown');
        expect(thrown?.speed).toBeCloseTo(32, 5);
    });

    it('does nothing when nothing is held', () => {
        const { world, log } = setup();

        world.release({ x: 10, y: 10 });

        expect(log).toEqual([]);
    });
});

describe('taking the monkey', () => {
    it('takes him by a point, and says so', () => {
        const { world, events } = withMonkey();

        expect(world.grab(MONKEY, { x: 300, y: 650 })).toBe(true);

        expect(events('monkey.grabbed')).toEqual([{ at: { x: 300, y: 650 } }]);
        expect(world.holding).toBe(true);
        expect(world.monkeyHeld).toBe(true);
        expect(world.resting).toBe(false);
    });

    it('does not take him twice, nor while a piece is held, nor when he is not there', () => {
        const { world, events } = withMonkey({ specs: [spec(1, 600, 300)] });
        expect(world.grab(MONKEY, { x: 300, y: 650 })).toBe(true);

        expect(world.grab(MONKEY, { x: 300, y: 650 })).toBe(false);
        expect(world.grab(1, { x: 600, y: 300 })).toBe(false);
        expect(events('monkey.grabbed')).toHaveLength(1);

        const piece = withMonkey({ specs: [spec(1, 600, 300)] });
        piece.world.grab(1, { x: 600, y: 300 });
        expect(piece.world.grab(MONKEY, { x: 300, y: 650 })).toBe(false);
        expect(piece.world.monkeyHeld).toBe(false);

        const none = setup({ specs: [] });
        expect(none.world.grab(MONKEY, { x: 300, y: 650 })).toBe(false);
        expect(none.world.holding).toBe(false);
    });

    it('does not catch him while he flies', () => {
        const { world, monkey, events } = withMonkey();
        monkey.fly({ x: 600, y: 100 });
        expect(world.grab(MONKEY, { x: 300, y: 660 })).toBe(false);
        expect(world.monkeyHeld).toBe(false);
        expect(events('monkey.grabbed')).toEqual([]);

        monkey.halt();
        expect(world.grab(MONKEY, { x: 300, y: 660 })).toBe(true);
    });

    it('is not what a piece being held means', () => {
        const { world } = withMonkey({ specs: [spec(1, 600, 300)] });
        world.grab(1, { x: 600, y: 300 });

        expect(world.holding).toBe(true);
        expect(world.monkeyHeld).toBe(false);
    });

    it('carries him to the pointer, on a spring', () => {
        const { world, monkey, advance } = withMonkey();
        world.grab(MONKEY, { x: 300, y: 665 });

        world.drag({ x: 300, y: 400 });
        advance(90);

        expect(monkey.position.y).toBeLessThan(500);
        expect(monkey.position.x).toBeCloseTo(300, -1);
    });

    it('lets go of a piece he is not holding', () => {
        const { world, events } = withMonkey();

        world.release({ x: 10, y: 0 });

        expect(events('monkey.thrown')).toEqual([]);
        expect(events('monkey.dropped')).toEqual([]);
    });

    it('puts him down when let go slowly, and says he was dropped', () => {
        const { world, monkey, events, advance } = withMonkey();
        world.grab(MONKEY, { x: 300, y: 665 });
        // He is still in the hand: the world is calm, but for the hand.
        advance(40);

        world.release({ x: 3.99, y: 0 });

        expect(events('monkey.dropped')).toEqual([undefined]);
        expect(events('monkey.thrown')).toEqual([]);
        expect(monkey.body.velocity.x).toBeCloseTo(3.99, 2);
        expect(world.holding).toBe(false);
        expect(world.monkeyHeld).toBe(false);
        expect(world.resting).toBe(false);
    });

    it('throws him at the pointer’s speed from 4 px per step', () => {
        const { world, monkey, events } = withMonkey();
        world.grab(MONKEY, { x: 300, y: 665 });

        world.release({ x: 4, y: 0 });

        expect(events('monkey.thrown')).toEqual([{ speed: 4 }]);
        expect(events('monkey.dropped')).toEqual([]);
        expect(monkey.body.velocity.x).toBeCloseTo(4, 2);
    });

    it('caps the throw at 26 px per step, a piece at 32', () => {
        const { world, monkey, events } = withMonkey();
        world.grab(MONKEY, { x: 300, y: 665 });

        world.release({ x: 30, y: 40 });

        const [thrown] = events('monkey.thrown');
        expect(thrown?.speed).toBeCloseTo(26, 5);
        expect(monkey.body.speed).toBeCloseTo(26, 3);
        expect(monkey.body.velocity.x).toBeCloseTo(15.6, 2);
    });

    it('is let go of when the world is disposed', () => {
        const { world, events } = withMonkey();
        world.grab(MONKEY, { x: 300, y: 665 });

        world.dispose();

        expect(events('monkey.dropped')).toEqual([undefined]);
        expect(world.monkeyHeld).toBe(false);
    });

    it('leaves him alone in the hand: he is not stood up or walked', () => {
        const { world, monkey, advance } = withMonkey();
        monkey.goTo(900, 3);
        world.grab(MONKEY, { x: 300, y: 665 });
        world.drag({ x: 300, y: 400 });

        advance(30);

        expect(monkey.body.velocity.x).not.toBe(3);
        expect(world.monkeyHeld).toBe(true);
    });
});

describe('taking the cigarette', () => {
    it('is near to a press within 22 px of it, and only while it lies', () => {
        const { world } = withCigarette();
        const { x, y } = cigaretteAt(world);
        const at = (dx: number): Point => ({ x: x + dx, y });

        expect(world.cigaretteNear(at(22))).toBe(true);
        expect(world.cigaretteNear(at(-22))).toBe(true);
        expect(world.cigaretteNear(at(23))).toBe(false);
        expect(withMonkey().world.cigaretteNear({ x: 300, y: 650 })).toBe(
            false,
        );
    });

    it('takes hold of it, says where, and holds the world awake', () => {
        const { world, events } = withCigarette();
        const at = cigaretteAt(world);
        expect(world.resting).toBe(true);

        expect(world.grab(CIGARETTE, at)).toBe(true);

        expect(world.cigaretteHeld).toBe(true);
        expect(world.holding).toBe(true);
        expect(world.monkeyHeld).toBe(false);
        expect(world.resting).toBe(false);
        expect(events('cig.grabbed')).toEqual([{ at }]);
    });

    it('cannot be taken when none lies, or with another thing in hand', () => {
        const none = withMonkey().world;
        expect(none.grab(CIGARETTE, { x: 300, y: 650 })).toBe(false);
        expect(none.cigaretteHeld).toBe(false);

        const { world, events } = withCigarette();
        const at = cigaretteAt(world);
        expect(world.grab(MONKEY, { x: 300, y: 650 })).toBe(true);
        expect(world.grab(CIGARETTE, at)).toBe(false);
        expect(events('cig.grabbed')).toEqual([]);
        world.release({ x: 0, y: 0 });
        expect(world.grab(CIGARETTE, at)).toBe(true);
        expect(world.grab(CIGARETTE, at)).toBe(false);
        expect(events('cig.grabbed')).toHaveLength(1);
    });

    it('is not taken by a grab that comes after it rolled away from the press', () => {
        const { world, events } = withCigarette();
        const { x, y } = cigaretteAt(world);

        expect(world.grab(CIGARETTE, { x: x + 30, y })).toBe(false);

        expect(world.cigaretteHeld).toBe(false);
        expect(events('cig.grabbed')).toEqual([]);
    });

    it('is held by its middle, whatever the point pressed', () => {
        const { world, advance } = withCigarette();
        const { x, y } = cigaretteAt(world);
        world.grab(CIGARETTE, { x: x + 15, y });

        world.drag({ x: 600, y: 400 });
        advance(200);

        expect(world.cigarette()?.x).toBeCloseTo(600, -1);
        expect(world.cigarette()?.y).toBeCloseTo(400, -1);
    });

    it('follows the pointer through the spring', () => {
        const { world, advance } = withCigaretteInHand();

        world.drag({ x: 700, y: 400 });
        advance(120);

        expect(world.cigarette()?.x).toBeGreaterThan(650);
        expect(world.cigarette()?.y).toBeLessThan(450);
    });

    it('is thrown at the pointer velocity, capped at 30 px per step', () => {
        const fast = withCigaretteInHand();
        const at = cigaretteAt(fast.world);
        fast.advance(40);
        fast.world.release({ x: 0, y: -90 });
        // Thrown, it keeps the page awake without a step to tell.
        expect(fast.world.resting).toBe(false);
        fast.advance(1);
        const rise = at.y - (fast.world.cigarette()?.y ?? 0);
        expect(rise).toBeGreaterThan(25);
        expect(rise).toBeLessThan(31);

        const slow = withCigaretteInHand();
        slow.world.release({ x: 0, y: -10 });
        slow.advance(1);
        const small = at.y - (slow.world.cigarette()?.y ?? 0);
        expect(small).toBeGreaterThan(5);
        expect(small).toBeLessThan(11);
    });

    it('is snatched from the hand: the hand lets go, the body goes, he says so', () => {
        const { world, events, advance } = withCigaretteInHand();
        const remove = vi.spyOn(Composite, 'remove');

        expect(world.pickUpCigarette(false)).toBe(true);

        // The hand's spring, and the body.
        expect(remove).toHaveBeenCalledTimes(2);
        remove.mockRestore();
        expect(world.cigaretteHeld).toBe(false);
        expect(world.holding).toBe(false);
        expect(world.cigaretteState).toBe('unlit');
        expect(world.cigarette()).toBeUndefined();
        expect(events('cig.snatched')).toEqual([undefined]);
        expect(events('cig.discarded')).toEqual([]);
        advance(40);
        expect(world.resting).toBe(true);
    });

    it('is given up on while held: the hand lets go and it is discarded, not snatched', () => {
        const { world, events } = withCigaretteInHand();

        expect(world.pickUpCigarette(true)).toBe(true);

        expect(world.holding).toBe(false);
        expect(events('cig.discarded')).toHaveLength(1);
        expect(events('cig.snatched')).toEqual([]);
    });

    it('is not snatched when picked up from the floor', () => {
        const { world, events } = withCigarette();

        world.pickUpCigarette(false);

        expect(events('cig.snatched')).toEqual([]);
    });

    it('leaves another thing in hand held when he picks his cigarette up', () => {
        const { world } = withCigarette();
        world.grab(MONKEY, { x: 300, y: 650 });

        world.pickUpCigarette(false);

        expect(world.monkeyHeld).toBe(true);
    });
});
