import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { traitsOf } from '../../../../assets/game/physics/kinds';
import type { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import type { Point } from '../../../../assets/game/events/game_events';
import {
    MONKEY,
    STEP,
    type PieceSpec,
} from '../../../../assets/game/physics/world';
import {
    lay,
    loosen,
    positionOf,
    put,
    setup,
    solid,
    spec,
    TWICE,
    twice,
    withMonkey,
    type MonkeyHarness,
} from './world_fixture';

const LONG = 100_000;
// The top of piece 1, and where his middle is when he hangs from it.
const EDGE = 280;
const HANGS = EDGE + 44;

const handsOf = ({ position, angle }: MonkeyBody): Point => ({
    x: position.x + 44 * Math.sin(angle),
    y: position.y - 44 * Math.cos(angle),
});

// Piece 1 is pinned at (500, 300), and he is in front of it, his hands `over` its edge.
const near = (
    over = 0,
    {
        ms = LONG,
        ...options
    }: { ms?: number; calm?: boolean; specs?: PieceSpec[] } = {},
): MonkeyHarness => {
    const harness = withMonkey({ specs: [spec(1, 500, 300)], ...options });
    put(harness.monkey, { x: 500, y: HANGS - over });
    harness.world.hangFor(ms);
    return harness;
};

const hanging = (options?: Parameters<typeof near>[1]): MonkeyHarness => {
    const harness = near(0, options);
    harness.advance(30);
    expect(harness.world.hang).toBe('hanging');
    return harness;
};

const drop = ({ monkey, advance }: MonkeyHarness): number => {
    let steps = 0;
    while (!(monkey.onFloor && monkey.grounded) && steps < 600) {
        advance(1);
        steps++;
    }
    return steps;
};

describe('taking hold of an edge', () => {
    it('goes down in front of what he stands on, and hangs from it by his hands', () => {
        const { world, monkey, events, advance } = withMonkey({
            specs: [spec(1, 500, 300)],
        });
        put(monkey, { x: 490, y: EDGE - 36 });
        advance(30);
        expect(monkey.grounded).toBe(true);
        expect(world.hang).toBe('failed');

        world.hangFor(LONG);
        expect(world.hang).toBe('reaching');
        advance(60);

        expect(world.hang).toBe('hanging');
        expect(monkey.hanging).toBe(true);
        expect(handsOf(monkey).x).toBeCloseTo(490, 0);
        expect(handsOf(monkey).y).toBeCloseTo(EDGE, 0);
        // The edge gives a little: he came at some 5 px per step.
        expect(events('item.bumped')).toHaveLength(1);
        const [bump] = events('item.bumped');
        expect(bump).toMatchObject({ id: 1, kind: 'block' });
        expect(bump?.velocity.y).toBeGreaterThan(4);
    });

    it('says nothing of a piece he takes gently', () => {
        expect(hanging().events('item.bumped')).toEqual([]);
    });

    it.each([
        [15, 'hanging'],
        [17, 'reaching'],
        [-15, 'hanging'],
        [-17, 'reaching'],
    ])('has his hands %f px over the edge: %s', (over, state) => {
        const { world, advance } = near(over);

        advance(1);

        expect(world.hang).toBe(state);
    });

    it('takes it with his hands where his body turns them', () => {
        const harness = withMonkey({ specs: [spec(1, 500, 300)] });
        const { world, monkey, advance } = harness;
        put(monkey, { x: 500 - 44, y: EDGE });
        Body.setAngle(monkey.body, Math.PI / 2);
        world.hangFor(LONG);

        advance(1);
        expect(world.hang).toBe('hanging');
        advance(1);
        expect(handsOf(monkey).x).toBeCloseTo(500, 0);
        expect(handsOf(monkey).y).toBeCloseTo(EDGE, 0);
    });

    it('is not for a piece that is no hold, nor for a loose one', () => {
        const traits = traitsOf('block', { hangable: 'false' });
        const slick = near(0, { specs: [spec(1, 500, 300, { traits })] });
        slick.advance(1);
        expect(slick.world.hang).toBe('reaching');

        const loose = near();
        loosen(loose.world, 1);
        loose.advance(1);
        expect(loose.world.hang).toBe('reaching');
    });

    it('fails once he is on the floor with none on his way', () => {
        const { world, monkey, advance } = withMonkey();
        world.hangFor(LONG);
        expect(monkey.aloft).toBe(false);
        advance(1);
        expect(world.hang).toBe('failed');

        put(monkey, { x: 300, y: 500 });
        world.hangFor(LONG);
        advance(20);
        expect(world.hang).toBe('reaching');
        advance(60);
        expect(world.hang).toBe('failed');
    });

    it('fails once he has landed on a lower piece, with none he can hold', () => {
        const smooth = traitsOf('block', { hangable: 'false' });
        const { world, monkey, advance } = withMonkey({
            specs: [
                spec(1, 500, 300, { traits: smooth }),
                spec(2, 500, 500, { traits: smooth }),
            ],
        });
        put(monkey, { x: 500, y: 280 - 35 });
        advance(30);
        world.hangFor(LONG);
        advance(5);
        expect(world.hang).toBe('reaching');
        advance(60);
        expect(monkey.soles.y).toBeCloseTo(480, 0);
        expect(world.hang).toBe('failed');
    });

    it('fails where nothing weighs', () => {
        const floating = near(0);
        floating.world.setZeroGravity(true);
        floating.advance(1);
        expect(floating.world.hang).toBe('failed');
    });

    it('is beyond him at a violent speed: his body strikes, and his hands go on', () => {
        const { world, monkey, advance } = near();
        put(monkey, monkey.position, { x: 0, y: 17.6 });
        advance(1);
        expect(world.hang).toBe('failed');

        const slower = near();
        put(slower.monkey, slower.monkey.position, { x: 0, y: 17.4 });
        slower.advance(1);
        expect(slower.world.hang).toBe('hanging');
        slower.advance(60);
        expect(slower.world.allHome()).toBe(true);
        expect(handsOf(slower.monkey).y).toBeCloseTo(EDGE, 0);
    });

    it('needs no monkey', () => {
        const { world, advance } = setup();
        expect(world.edgeBelow).toBe(false);
        advance(1);
        expect(world.hang).toBe('failed');
    });
});

describe('an edge under his soles', () => {
    const above = (
        x: number,
        y: number,
        over = 35,
        specs = [spec(1, 500, y + 20)],
    ): boolean => {
        const { world, monkey } = withMonkey({ specs });
        put(monkey, { x, y: y - over });
        return world.edgeBelow;
    };

    it('is what he stands on, where his hands would find it', () => {
        expect(above(500, 280)).toBe(true);
        expect(above(500, 280, 50)).toBe(true);
        expect(above(500, 280, 52)).toBe(false);
        // 18 px from its end is the last place for them.
        expect(above(568 + 16, 280)).toBe(false);
        expect(above(532 + 15, 280)).toBe(true);
    });

    it('is where the page draws it, under the box of its piece', () => {
        const ink = { top: -8, bottom: 20 };
        expect(above(500, 280, 35, [spec(1, 500, 300, { ink })])).toBe(true);
    });

    it('is none where nothing weighs', () => {
        const { world, monkey } = withMonkey({ specs: [spec(1, 500, 300)] });
        put(monkey, { x: 500, y: 245 });
        expect(world.edgeBelow).toBe(true);
        world.setZeroGravity(true);
        expect(world.edgeBelow).toBe(false);
    });

    it('is high enough for him to hang there, then to drop', () => {
        expect(above(500, 559)).toBe(true);
        expect(above(500, 560)).toBe(false);
    });
});

describe('hanging', () => {
    it('swings lightly, and comes to rest within 3 s', () => {
        const { monkey, advance } = near();
        let widest = 0;
        for (let i = 0; i < 40; i++) {
            advance(1);
            widest = Math.max(widest, Math.abs(monkey.angle));
        }
        expect(widest).toBeGreaterThan(0.08);
        expect(widest).toBeLessThan(0.3);

        advance(140);
        expect(Math.abs(monkey.angle)).toBeLessThan(0.02);
        expect(monkey.body.speed).toBeLessThan(0.05);
    });

    it('takes most of his speed, whichever way he comes', () => {
        const { monkey, advance } = near();
        put(monkey, monkey.position, { x: 10, y: 0 });
        advance(1);
        expect(monkey.body.speed).toBeLessThan(6);
    });

    it.each([
        [900, 1],
        [100, -1],
    ])('swings first the way he was going (to %i)', (x, side) => {
        const { monkey, advance } = near();
        monkey.goTo(x, 3);
        advance(6);
        expect(Math.sign(monkey.angle)).toBe(side);
    });

    it('does not swing on a calm page, whatever his angle', () => {
        const { world, monkey, advance } = near(0, { calm: true });
        Body.setAngle(monkey.body, 0.3);
        advance(1);
        expect(world.hang).toBe('hanging');

        advance(4);
        for (let i = 0; i < 60; i++) {
            advance(1);
            expect(Math.abs(monkey.angle)).toBeLessThan(0.02);
        }
        expect(handsOf(monkey).y).toBeCloseTo(EDGE, 0);
    });

    it('is not being on his feet, and his weight frees nothing', () => {
        const { world, monkey, events, advance } = hanging();

        for (let i = 0; i < 600; i++) {
            advance(1);
            expect(monkey.grounded).toBe(false);
            expect(world.resting).toBe(false);
        }

        expect(world.hang).toBe('hanging');
        expect(world.allHome()).toBe(true);
        expect(events('item.freed')).toEqual([]);
        expect(events('monkey.landed')).toEqual([]);
        expect(events('monkey.hit')).toEqual([]);
    });

    it('lets go after the time he was given, and lands on the next one under him', () => {
        const below = spec(2, 500, 500);
        const harness = near(0, {
            ms: 300,
            specs: [spec(1, 500, 300), below],
        });
        const { world, monkey, advance, events } = harness;
        advance(1);
        // The step that takes hold is not counted.
        advance(Math.round(300 / STEP));
        expect(world.hang).toBe('hanging');
        advance(1);
        expect(world.hang).toBe('done');
        expect(monkey.hanging).toBe(false);
        expect(monkey.aloft).toBe(false);

        advance(60);
        expect(monkey.soles.y).toBeCloseTo(480, 0);
        expect(world.allHome()).toBe(true);
        advance(180);
        expect(world.resting).toBe(true);
        expect(events('monkey.landed')).toHaveLength(1);
    });

    it('lets go when told to, but not from the visitor’s hand', () => {
        const { world, advance } = near();
        world.letGoOfEdge();
        expect(world.hang).toBe('done');
        advance(10);
        expect(world.hang).toBe('done');

        const held = near();
        held.world.grab(MONKEY, held.monkey.position);
        held.world.letGoOfEdge();
        expect(held.world.hang).toBe('reaching');
    });

    it('wakes the page as his hands open, though nothing moved for long', () => {
        const { world, advance } = near(0, { calm: true });
        advance(300);
        world.letGoOfEdge();
        expect(world.resting).toBe(false);
    });

    it('wakes nothing when his hands hold nothing', () => {
        const { world, advance } = withMonkey();
        advance(100);
        expect(world.resting).toBe(true);
        world.letGoOfEdge();
        expect(world.resting).toBe(true);
    });
});

describe('what makes him let go', () => {
    it('is a loose piece thrown at him, which he feels there', () => {
        const harness = hanging({
            specs: [spec(1, 500, 300), spec(2, 800, 330)],
        });
        const { world, events, advance } = harness;
        expect(solid(harness.monkey)).toBe(true);
        world.grab(2, { x: 800, y: 330 });
        world.release({ x: -14, y: -2 });

        advance(30);

        expect(events('monkey.hit')[0]?.against).toBe('piece');
        expect(world.hang).toBe('failed');
        expect(drop(harness)).toBeLessThan(120);
    });

    it('is not one that only brushes him', () => {
        const { world, advance } = hanging({
            specs: [spec(1, 500, 300), spec(2, 800, 330)],
        });
        lay(world, 2, { x: 575, y: 340 });
        advance(20);
        expect(world.hang).toBe('hanging');
    });

    it('is a blast, which throws him', () => {
        // The bomb waits on a shelf.
        const harness = hanging({
            specs: [spec(1, 500, 300), spec(2, 640, 400)],
        });
        const { world, monkey, events, advance } = harness;
        world.placeBomb({ x: 640, y: 350 });
        let fastest = 0;
        for (let i = 0; i < 120; i++) {
            advance(1);
            fastest = Math.min(fastest, monkey.body.velocity.x);
        }
        expect(events('monkey.blasted')).toHaveLength(1);
        expect(fastest).toBeLessThan(-8);
        expect(world.hang).toBe('failed');
        expect(monkey.hanging).toBe(false);
    });

    it('is a blast on the spot: he is not held back a step', () => {
        const { world, monkey, tickClock } = hanging({
            specs: [spec(1, 500, 300), spec(2, 640, 400)],
        });
        world.placeBomb({ x: 640, y: 350 });
        tickClock(1500);
        expect(monkey.hanging).toBe(false);
    });

    it('is gravity going: he floats', () => {
        const { world, monkey, advance } = hanging();
        world.setZeroGravity(true);
        advance(1);
        expect(world.hang).toBe('failed');
        advance(120);
        expect(monkey.position.y).toBeLessThan(HANGS);
    });

    it('is a tornado that takes his piece: the air does not take him', () => {
        const { world, monkey, advance } = hanging();
        world.startTornado(500);
        for (let i = 0; i < 120 && world.hang === 'hanging'; i++) {
            expect(world.allHome()).toBe(true);
            advance(1);
        }
        expect(world.hang).toBe('failed');
        expect(world.allHome()).toBe(false);
        advance(60);
        expect(monkey.onFloor).toBe(true);
    });

    it('is his piece put straight under his hands', () => {
        const { world, monkey, advance } = withMonkey({
            specs: [spec(1, 500, 300)],
        });
        loosen(world, 1);
        world.send(1, 'arc', { lean: 0.3 });
        advance(200);
        put(monkey, { x: 500, y: HANGS });
        world.hangFor(LONG);
        advance(60);
        expect(world.hang).toBe('hanging');

        world.restore(1);
        advance(1);
        expect(world.hang).toBe('failed');
    });

    it('is his piece leaving the side of the page, where it was planted', () => {
        const { world, monkey, advance } = withMonkey({
            specs: [spec(1, 500, 300)],
        });
        loosen(world, 1);
        world.take(1);
        expect(world.plant(1, 1)).toBe(true);
        advance(120);
        const { x, y } = positionOf(world, 1);
        put(monkey, { x: x - 20, y: y + 5 });
        world.hangFor(LONG);
        advance(60);
        expect(world.hang).toBe('hanging');

        world.restore(1);
        advance(1);
        expect(world.hang).toBe('failed');
    });

    it('is super-monkey taking off', () => {
        const { world, monkey, advance } = hanging();
        monkey.fly({ x: 900, y: 100 });
        advance(2);
        expect(world.hang).toBe('failed');
        expect(monkey.flying).toBe(true);
    });
});

describe('a piece that comes loose while he hangs from it', () => {
    it('takes him down with it, and he lets go as they land', () => {
        const harness = hanging();
        const { world, monkey, advance } = harness;
        loosen(world, 1);
        for (let i = 0; i < 12; i++) {
            advance(1);
            expect(world.hang).toBe('hanging');
            const { x, y } = positionOf(world, 1);
            const hands = handsOf(monkey);
            expect(Math.hypot(hands.x - x, hands.y - y)).toBeLessThan(28);
        }
        expect(positionOf(world, 1).y).toBeGreaterThan(315);
        expect(monkey.position.y).toBeGreaterThan(HANGS + 12);

        expect(drop(harness)).toBeLessThan(120);
        expect(world.hang).toBe('failed');
        advance(240);
        expect(world.resting).toBe(true);
    });

    it('is let go of when it lands on something up there', () => {
        const harness = hanging({
            specs: [
                spec(1, 500, 300, { width: 300 }),
                spec(2, 600, 380, { width: 80 }),
                spec(3, 400, 380, { width: 80 }),
            ],
        });
        const { world, advance } = harness;
        loosen(world, 1);
        advance(8);
        expect(world.hang).toBe('hanging');
        advance(60);
        expect(world.hang).toBe('failed');
        expect(positionOf(world, 1).y).toBeLessThan(420);
        expect(drop(harness)).toBeLessThan(120);
    });

    it('is let go of on the 11th step of one that did not fall, nor goes at 2 px a step', () => {
        const shelf = (): MonkeyHarness => {
            const harness = hanging({
                specs: [
                    spec(1, 500, 300, { width: 300 }),
                    spec(2, 500, 340, { width: 300 }),
                ],
            });
            loosen(harness.world, 1);
            harness.advance(10);
            expect(harness.world.hang).toBe('hanging');
            return harness;
        };
        const { world, advance } = shelf();
        advance(1);
        expect(world.hang).toBe('failed');

        const moving = shelf();
        loosen(moving.world, 1, { x: 2, y: 0 });
        moving.advance(1);
        expect(moving.world.hang).toBe('hanging');
    });

    it('carries him in the visitor’s hand for as long as he likes, but not to the floor', () => {
        const { world, monkey, advance } = hanging();
        world.grab(1, { x: 500, y: 300 });
        for (let x = 500; x < 700; x += 4) {
            world.drag({ x, y: 300 });
            advance(1);
        }
        advance(200);
        expect(world.hang).toBe('hanging');
        expect(monkey.position.x).toBeGreaterThan(660);
        expect(monkey.onFloor).toBe(false);

        for (let y = 300; y < 640; y += 4) {
            world.drag({ x: 700, y });
            advance(1);
        }
        expect(world.hang).toBe('failed');
        expect(world.pieceHeld).toBe(true);
    });

    it('shakes him off when the visitor pulls it hard', () => {
        const { world, monkey, advance } = hanging();
        world.grab(1, { x: 500, y: 300 });
        for (let x = 500; x < 900; x += 40) {
            world.drag({ x, y: 300 });
            advance(1);
        }
        expect(world.hang).toBe('failed');
        expect(monkey.position.x).toBeLessThan(800);
    });

    it('leaves his hands when it is taken, or put back', () => {
        const taken = hanging();
        loosen(taken.world, 1);
        taken.advance(3);
        taken.world.take(1);
        taken.advance(1);
        expect(taken.world.hang).toBe('failed');

        const restored = hanging();
        loosen(restored.world, 1);
        restored.advance(3);
        restored.world.restore(1);
        restored.advance(1);
        expect(restored.world.hang).toBe('failed');
        expect(restored.world.allHome()).toBe(true);
    });
});

describe('one twice as big', () => {
    const big = (over = 0): MonkeyHarness => {
        const harness = withMonkey({
            specs: twice([spec(1, 500, 300)]),
            bounds: TWICE,
        });
        put(harness.monkey, { x: 1000, y: 2 * HANGS - over });
        harness.world.hangFor(LONG);
        harness.advance(1);
        return harness;
    };
    const hands = ({ position, angle }: MonkeyBody): Point => ({
        x: position.x + 88 * Math.sin(angle),
        y: position.y - 88 * Math.cos(angle),
    });

    it('takes an edge from twice as far, and hangs from it at arm’s length', () => {
        const { world, monkey, advance } = big();
        expect(world.hang).toBe('hanging');
        expect(big(31).world.hang).toBe('hanging');
        expect(big(33).world.hang).not.toBe('hanging');

        advance(180);
        expect(hands(monkey).y).toBeCloseTo(2 * EDGE, 0);
        expect(Math.abs(monkey.angle)).toBeLessThan(0.05);
    });

    it('needs as much more room under him', () => {
        const above = (y: number): boolean => {
            const { world, monkey } = withMonkey({
                specs: twice([spec(1, 500, y + 20)]),
                bounds: TWICE,
            });
            put(monkey, { x: 1000, y: 2 * y - 70 });
            return world.edgeBelow;
        };
        expect(above(559)).toBe(true);
        expect(above(560)).toBe(false);
    });

    it('finds the edge under him as far down as it is drawn', () => {
        const ink = { top: 4, bottom: 20 };
        const { world, monkey } = withMonkey({
            specs: twice([spec(1, 500, 300, { ink })]),
            bounds: TWICE,
        });
        put(monkey, { x: 1000, y: 2 * EDGE - 70 });
        expect(world.edgeBelow).toBe(true);
    });

    it('takes it with his hands where his body turns them', () => {
        const { world, monkey, advance } = withMonkey({
            specs: twice([spec(1, 500, 300)]),
            bounds: TWICE,
        });
        put(monkey, { x: 1000 - 88, y: 2 * EDGE });
        Body.setAngle(monkey.body, Math.PI / 2);
        world.hangFor(LONG);
        advance(2);
        expect(world.hang).toBe('hanging');
        expect(hands(monkey).x).toBeCloseTo(1000, -1);
        expect(world.holdAt?.x).toBeCloseTo(1000, -1);
        expect(hands(monkey).y).toBeCloseTo(2 * EDGE, -1);
    });

    it('opens his hands onto what he touches, and drops to what is 6 px lower', () => {
        const under = spec(2, 500, HANGS + 35 + 3 + 20);
        const { world, monkey, advance } = withMonkey({
            specs: twice([spec(1, 500, 300), under]),
            bounds: TWICE,
        });
        put(monkey, { x: 1000, y: 2 * HANGS });
        world.hangFor(500);
        advance(1);
        let { y } = monkey.position;
        while (world.hang === 'hanging') {
            ({ y } = monkey.position);
            advance(1);
        }
        expect(monkey.position.y - y).toBeLessThan(2);
    });

    // The visitor has just taken him, in front of an edge his hands then close on.
    const taken = (
        at: Point = { x: 1000, y: 2 * HANGS },
        specs = [spec(1, 500, 300)],
    ): MonkeyHarness & { to: (at: Point, steps?: number) => void } => {
        const harness = withMonkey({ specs: twice(specs), bounds: TWICE });
        const { world, monkey, advance } = harness;
        put(monkey, { x: 1000, y: 2 * HANGS });
        world.grab(MONKEY, monkey.position);
        world.drag(at);
        advance(5);
        expect(world.hang).toBe('hanging');
        return {
            ...harness,
            to: (aim, steps = 1): void => {
                world.drag(aim);
                advance(steps);
            },
        };
    };

    it('is held in the hand by an arm twice as long, and is back under his hands as soon', () => {
        const still = taken();
        still.advance(40);
        expect(still.monkey.position.y).toBeCloseTo(2 * HANGS, 0);

        const { world, monkey, advance, to } = taken();
        to({ x: 1000, y: 2 * HANGS - 60 }, 3);
        const before = monkey.position.y;
        expect(before).toBeLessThan(2 * HANGS - 25);
        world.release({ x: 0, y: 0 });
        advance(8);
        expect(world.hang).toBe('hanging');
        expect(monkey.position.y).toBeGreaterThan(2 * HANGS - 12);
    });

    it('is pulled off by the hand from twice as far', () => {
        const at = { x: 1000, y: 2 * HANGS };
        const { world, to } = taken();
        to({ ...at, x: at.x + 120 });
        expect(world.hang).toBe('hanging');
        to({ ...at, x: at.x + 121 });
        expect(world.hang).toBe('failed');
    });

    it('slips when the hand stays twice as far from where he hangs', () => {
        const slipsAt = (far: number): boolean => {
            // From there it does not pull him off: only where it stays counts.
            const { world, to } = taken({ x: 1000, y: 2 * HANGS - 60 });
            to({ x: 1000, y: 2 * HANGS - far }, 20);
            return world.hang !== 'hanging';
        };
        expect(slipsAt(151)).toBe(false);
        expect(slipsAt(153)).toBe(true);
    });

    it('is put down on an edge twice as far under his soles', () => {
        const stands = (under: number): boolean => {
            const soles = HANGS + 35;
            const { world } = taken(undefined, [
                spec(1, 500, 300),
                spec(2, 500, soles + under + 20),
            ]);
            world.release({ x: 0, y: 0 });
            return world.hang !== 'hanging';
        };
        expect(stands(19)).toBe(true);
        expect(stands(21)).toBe(false);
    });
});
