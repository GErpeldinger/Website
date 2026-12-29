import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import { traitsOf } from '../../../../assets/game/physics/kinds';
import { MONKEY, type PieceSpec } from '../../../../assets/game/physics/world';
import {
    loosen,
    positionOf,
    put,
    spec,
    withMonkey,
    type MonkeyHarness,
} from './world_fixture';

// The hand moves this fast, in px per step.
const SLOW = 4;

interface Dragged extends MonkeyHarness {
    // The pointer goes there in a straight line, and the world with it.
    to: (at: Point, speed?: number) => void;
    // Where it is.
    pointer: Point;
}

// The visitor has him by the middle, under piece 1 (its top edge is at 280) and clear of it.
const inHand = (specs: PieceSpec[] = [spec(1, 500, 300)]): Dragged => {
    const harness = withMonkey({ specs });
    const { world, monkey, advance } = harness;
    const pointer = { x: 500, y: 420 };
    put(monkey, pointer);
    world.grab(MONKEY, pointer);
    advance(1);
    return {
        ...harness,
        pointer,
        to: (at, speed = SLOW): void => {
            const [dx, dy] = [at.x - pointer.x, at.y - pointer.y];
            const steps = Math.ceil(Math.hypot(dx, dy) / speed);
            for (let i = 0; i < steps; i++) {
                pointer.x += dx / steps;
                pointer.y += dy / steps;
                world.drag(pointer);
                advance(1);
            }
        },
    };
};

// He has just caught piece 1, the pointer still near.
const gripping = (specs?: PieceSpec[]): Dragged => {
    const harness = inHand(specs);
    harness.to({ x: 500, y: 330 });
    harness.advance(10);
    expect(harness.world.hang).toBe('hanging');
    return harness;
};

describe('dragged past an edge', () => {
    it('takes hold of it, and says so once', () => {
        const { world, monkey, events, to, advance } = inHand();
        to({ x: 500, y: 380 });
        expect(world.hang).toBe('failed');
        expect(world.holdAt).toBeUndefined();

        to({ x: 500, y: 330 });
        advance(20);

        expect(world.hang).toBe('hanging');
        expect(monkey.hanging).toBe(true);
        expect(world.monkeyHeld).toBe(true);
        expect(world.holdAt?.x).toBeCloseTo(500, 0);
        expect(world.holdAt?.y).toBeCloseTo(280, 0);
        expect(events('monkey.gripped')).toEqual([{ id: 1, by: 'drag' }]);
        expect(events('monkey.slipped')).toEqual([]);
        expect(world.allHome()).toBe(true);
    });

    it('holds on as long as the hand stays near', () => {
        const { world, advance, to } = gripping();
        to({ x: 540, y: 350 });
        advance(600);
        expect(world.hang).toBe('hanging');
        expect(world.allHome()).toBe(true);
    });

    it('slips when the visitor insists, and takes no other edge for a second', () => {
        const { world, monkey, events, to, advance } = gripping();
        to({ x: 500, y: 400 });

        expect(world.hang).toBe('failed');
        expect(monkey.hanging).toBe(false);
        expect(events('monkey.slipped')).toEqual([{ cause: 'pulled' }]);
        expect(world.allHome()).toBe(true);
        // Back where he could take it.
        to({ x: 500, y: 328 }, 2);
        advance(20);
        expect(world.hang).toBe('failed');
        advance(10);
        expect(world.hang).toBe('hanging');
        expect(events('monkey.gripped')).toHaveLength(2);
    });

    it('holds on until the hand is 60 px away, to the pixel', () => {
        const { world, monkey, events, advance } = withMonkey({
            specs: [spec(1, 500, 300)],
        });
        put(monkey, { x: 500, y: 330 });
        world.grab(MONKEY, monkey.position);
        advance(10);
        world.drag({ x: 560, y: 330 });
        advance(1);
        expect(world.hang).toBe('hanging');
        world.drag({ x: 561, y: 330 });
        advance(1);
        expect(events('monkey.slipped')).toHaveLength(1);
    });

    it('holds it where his hands are, not at its middle', () => {
        const { world, to } = inHand();
        to({ x: 530, y: 420 });
        to({ x: 530, y: 330 });
        expect(world.holdAt?.x).toBeCloseTo(530, 0);
    });

    it('rests his hands for a second after a slip, to the step', () => {
        const { world, events, pointer, advance } = gripping();
        const move = (by: number): void => {
            pointer.y += by;
            world.drag(pointer);
            advance(1);
        };
        while (events('monkey.slipped').length === 0) {
            move(4);
        }
        let steps = 0;
        while (world.hang !== 'hanging' && steps < 100) {
            move(Math.max(-4, 330 - pointer.y));
            steps++;
        }
        expect(steps).toBe(61);
    });

    it('breaks nothing as he springs back into the hand', () => {
        // The next piece is right over the one he slips from.
        const { world, events, to, advance } = gripping([
            spec(1, 500, 300),
            spec(2, 500, 245),
        ]);
        to({ x: 500, y: 264 });
        expect(events('monkey.slipped')).toEqual([{ cause: 'pulled' }]);
        for (let i = 0; i < 12; i++) {
            to({ x: 500, y: 264 - 4 * i });
        }
        expect(events('item.freed')).toEqual([]);
        advance(20);
        expect(world.allHome()).toBe(true);
    });

    it.each([
        [10, 7],
        [11, 14],
    ])(
        'lets the hand have him at its own speed after that (%i steps later: %i)',
        (later, speed) => {
            const { world, monkey, events, pointer, advance } = gripping();
            while (events('monkey.slipped').length === 0) {
                pointer.y += 4;
                world.drag(pointer);
                advance(1);
            }
            advance(later);
            const from = monkey.position.x;
            put(monkey, monkey.position, { x: 30, y: 0 });
            advance(1);
            // Of the 15 px, or the 30 he was given, the hand takes half back at once.
            expect(monkey.position.x - from).toBeCloseTo(speed, 0);
        },
    );

    it('takes the piece off with a jerk', () => {
        const { world, events, to } = gripping();
        to({ x: 700, y: 400 }, 25);

        expect(events('monkey.slipped')).toEqual([{ cause: 'broke' }]);
        expect(events('item.freed')).toEqual([
            expect.objectContaining({ id: 1, by: 'impact' }),
        ]);
        expect(world.hang).toBe('failed');
        expect(world.monkeyHeld).toBe(true);
    });

    it('slips at 17 px a step, just under that', () => {
        const { world, events, to } = gripping();
        to({ x: 500, y: 330 + 17 * 8 }, 17);
        expect(events('monkey.slipped')).toEqual([{ cause: 'pulled' }]);
        expect(world.allHome()).toBe(true);
    });

    // The pointer moves once a frame, which takes so many steps.
    it.each([
        [1, 14, 'pulled'],
        [2, 14, 'pulled'],
        [3, 14, 'pulled'],
        [1, 18, 'broke'],
        [2, 18, 'broke'],
        [3, 18, 'broke'],
    ])(
        'takes %i steps a frame at %i px a step as any other: %s',
        (steps, speed, cause) => {
            const { world, events, pointer, advance } = gripping();
            for (let moved = 0; moved < 200; moved += steps * speed) {
                pointer.y += steps * speed;
                world.drag(pointer);
                advance(steps);
            }
            expect(events('monkey.slipped')).toEqual([{ cause }]);
        },
    );

    it('slips too when the hand that caught him on its way stays far from there', () => {
        const { world, events, pointer, to, advance } = inHand();
        // Faster than he follows: he catches the edge far behind it.
        to({ x: 500, y: 245 }, 12);
        expect(world.hang).toBe('hanging');
        advance(5);
        expect(events('monkey.slipped')).toEqual([]);
        advance(1);
        expect(events('monkey.slipped')).toEqual([{ cause: 'pulled' }]);
        expect(pointer.y).toBeCloseTo(245, 6);
    });

    it('is too fast for his hands at the speed that breaks', () => {
        const { world, events, to } = inHand();
        to({ x: 500, y: 60 }, 40);
        expect(events('monkey.gripped')).toEqual([]);
        expect(world.monkeyHeld).toBe(true);
    });

    it('is nothing to him with a piece in his hands, where nothing weighs, or for what is no hold', () => {
        const full = inHand([spec(1, 500, 300), spec(2, 800, 600)]);
        full.world.release({ x: 0, y: 0 });
        loosen(full.world, 2);
        expect(full.world.take(2)).toBe(true);
        full.world.grab(MONKEY, full.monkey.position);
        full.to({ x: 500, y: 330 });
        full.advance(20);
        expect(full.world.hang).toBe('failed');

        const floating = inHand();
        floating.world.setZeroGravity(true);
        floating.to({ x: 500, y: 330 });
        floating.advance(20);
        expect(floating.events('monkey.gripped')).toEqual([]);

        const slick = inHand([
            spec(1, 500, 300, {
                traits: traitsOf('block', { hangable: 'false' }),
            }),
        ]);
        slick.to({ x: 500, y: 330 });
        slick.advance(20);
        expect(slick.world.hang).toBe('failed');
    });

    it('is for later while he grows back from the background', () => {
        const { world, monkey, advance } = withMonkey({
            specs: [spec(1, 500, 300)],
        });
        monkey.recede({ x: 500, y: 365 }, 0.5);
        world.grab(MONKEY, monkey.position);
        world.drag({ x: 500, y: 330 });
        let grown = 0;
        while (monkey.size < 1 && grown < 200) {
            advance(1);
            grown++;
            expect(world.hang).toBe('failed');
        }
        expect(grown).toBeGreaterThan(1);
        advance(10);
        expect(world.hang).toBe('hanging');
    });

    it('forgets the edge he was looking for by himself', () => {
        const { world, monkey, advance } = withMonkey({
            specs: [spec(1, 500, 300)],
        });
        put(monkey, { x: 800, y: 300 });
        world.hangFor(100_000);
        world.grab(MONKEY, monkey.position);
        advance(1);
        expect(world.hang).toBe('failed');
    });
});

describe('his arm, in the hand', () => {
    it('stretches between the edge and the hand', () => {
        const { monkey, world, to, advance } = gripping();
        // His arm is 44 px long: the hand has him 55 px further, and the edge as much.
        to({ x: 500, y: 385 });
        advance(60);
        expect(world.hang).toBe('hanging');
        expect(monkey.position.y).toBeGreaterThan(345);
        expect(monkey.position.y).toBeLessThan(375);
        to({ x: 540, y: 330 });
        advance(60);
        expect(monkey.position.x).toBeGreaterThan(520);
    });

    it('pulls him nowhere within its length, so he passes over the edge on his feet', () => {
        const { monkey, world, to, advance } = gripping();
        to({ x: 500, y: 285 });
        advance(60);
        expect(world.hang).toBe('hanging');
        expect(monkey.position.y).toBeCloseTo(285, 0);
        expect(monkey.angle).toBeCloseTo(0, 2);
    });

    it('is his arm again for a visitor who takes him as he hangs by himself', () => {
        const { world, monkey, advance } = withMonkey({
            specs: [spec(1, 500, 300)],
        });
        put(monkey, { x: 500, y: 324 });
        world.hangFor(100_000);
        advance(120);
        world.grab(MONKEY, monkey.position);
        world.drag({ x: 500, y: 290 });
        advance(60);
        expect(world.hang).toBe('hanging');
        expect(monkey.position.y).toBeCloseTo(290, 0);
        expect(monkey.angle).toBeCloseTo(0, 1);
    });

    it('brings him back under his hands when he is let go of, from above the edge too', () => {
        for (const y of [285, 380]) {
            const { monkey, world, to, advance } = gripping();
            to({ x: 500, y });
            world.release({ x: 0, y: 0 });
            let fastest = 0;
            for (let i = 0; i < 30; i++) {
                advance(1);
                fastest = Math.max(fastest, monkey.body.speed);
            }
            expect(world.hang).toBe('hanging');
            expect(monkey.position.y).toBeGreaterThan(300);
            expect(monkey.position.y).toBeLessThan(345);
            expect(fastest).toBeLessThan(10);
            expect(world.allHome()).toBe(true);
        }
    });

    it('takes his hands back over his head as he goes down with it', () => {
        const { monkey, world, to, advance } = gripping();
        to({ x: 530, y: 360 });
        world.release({ x: 0, y: 0 });
        loosen(world, 1);
        advance(12);
        expect(world.hang).toBe('hanging');
        const { x, y } = world.holdAt ?? { x: 0, y: 0 };
        expect(
            Math.hypot(monkey.position.x - x, monkey.position.y - y),
        ).toBeCloseTo(44, -0.7);
        expect(Math.abs(monkey.position.x - x)).toBeLessThan(8);
    });

    it('keeps him upright, whole turns forgotten, though the hand has him by a foot', () => {
        const { world, monkey, advance } = withMonkey({
            specs: [spec(1, 500, 300)],
        });
        put(monkey, { x: 500, y: 330 });
        world.grab(MONKEY, { x: 510, y: 355 });
        advance(5);
        expect(world.hang).toBe('hanging');
        Body.setAngle(monkey.body, 2 * Math.PI + 2.5);
        Body.setAngularVelocity(monkey.body, 0.2);
        advance(5);
        expect(monkey.body.angle).toBeLessThan(2.5);
        expect(monkey.body.angle).toBeGreaterThan(0.5);
        advance(60);
        expect(Math.abs(monkey.angle)).toBeLessThan(0.2);
        expect(world.allHome()).toBe(true);
    });

    it('throws him nowhere once let go of, whichever way up he is', () => {
        for (const angle of [1.5, 3, -2]) {
            const { monkey, world, advance } = gripping([
                spec(1, 500, 300),
                spec(2, 560, 300),
                spec(3, 440, 300),
            ]);
            Body.setAngle(monkey.body, angle);
            world.release({ x: 0, y: 0 });
            let fastest = 0;
            for (let i = 0; i < 36; i++) {
                advance(1);
                fastest = Math.max(fastest, monkey.body.speed);
            }
            expect(fastest).toBeLessThan(12);
            expect(world.hang).toBe('hanging');
            expect(world.allHome()).toBe(true);
        }
    });
});

describe('let go of while he holds an edge', () => {
    it('hangs there for a moment, then drops in front of the page', () => {
        const { world, monkey, events, advance } = gripping();
        world.release({ x: 0, y: 0 });
        expect(events('monkey.dropped')).toHaveLength(1);
        advance(36);
        expect(world.hang).toBe('hanging');
        advance(1);
        expect(world.hang).toBe('done');
        expect(monkey.aloft).toBe(false);
        expect(events('monkey.slipped')).toEqual([]);
        advance(120);
        expect(monkey.onFloor).toBe(true);
        expect(world.allHome()).toBe(true);
    });

    it('is thrown as fast as ever, and lets go first', () => {
        const thrown = gripping();
        thrown.world.release({ x: 20, y: -10 });
        expect(thrown.world.hang).toBe('done');
        expect(thrown.monkey.body.velocity).toEqual({ x: 20, y: -10 });
        expect(thrown.events('monkey.thrown')).toEqual([
            { speed: Math.hypot(20, 10) },
        ]);
        expect(thrown.events('monkey.slipped')).toEqual([]);

        const free = inHand();
        free.world.release({ x: 20, y: -10 });
        thrown.advance(10);
        free.advance(10);
        expect(thrown.monkey.position.x - 500).toBeCloseTo(
            free.monkey.position.x - 500,
            -1,
        );
    });
});

describe('what opens his hands in the visitor’s', () => {
    it('is the piece coming loose', () => {
        const { world, events, advance } = gripping();
        // The bomb's own way of taking it off.
        world.setZeroGravity(true);
        advance(1);
        expect(events('monkey.slipped')).toEqual([{ cause: 'gone' }]);
    });

    it('is a blast', () => {
        const { world, events, tickClock, advance } = gripping([
            spec(1, 500, 300),
            spec(2, 640, 400),
        ]);
        world.placeBomb({ x: 640, y: 350 });
        tickClock(1500);
        advance(1);
        expect(events('monkey.slipped')).toEqual([{ cause: 'blast' }]);
        expect(world.monkeyHeld).toBe(true);
    });
});

describe('what he says of it on his own', () => {
    const alone = (): MonkeyHarness => {
        const harness = withMonkey({
            specs: [spec(1, 500, 300), spec(2, 800, 340)],
        });
        put(harness.monkey, { x: 500, y: 324 });
        harness.world.hangFor(100_000);
        harness.advance(30);
        return harness;
    };

    it('is that he took it by himself, in front of the page', () => {
        const { events, monkey } = alone();
        expect(events('monkey.gripped')).toEqual([{ id: 1, by: 'fall' }]);
        expect(monkey.aloft).toBe(true);
    });

    it('is what struck him, or the piece gone, but not his own letting go or flying off', () => {
        const struck = alone();
        struck.world.grab(2, positionOf(struck.world, 2));
        struck.world.release({ x: -14, y: -2 });
        struck.advance(30);
        expect(struck.events('monkey.slipped')).toEqual([{ cause: 'hit' }]);

        const fallen = alone();
        loosen(fallen.world, 1);
        fallen.advance(120);
        expect(fallen.events('monkey.slipped')).toEqual([{ cause: 'gone' }]);

        const taken = alone();
        loosen(taken.world, 1);
        taken.advance(2);
        expect(taken.world.hang).toBe('hanging');
        taken.world.grab(MONKEY, taken.monkey.position);
        taken.advance(1);
        expect(taken.events('monkey.slipped')).toEqual([{ cause: 'gone' }]);

        const free = alone();
        free.world.letGoOfEdge();
        free.advance(5);
        expect(free.events('monkey.slipped')).toEqual([]);

        const flying = alone();
        flying.monkey.fly({ x: 900, y: 100 });
        flying.advance(2);
        expect(flying.world.hang).toBe('failed');
        expect(flying.events('monkey.slipped')).toEqual([]);
        expect(Body.getSpeed(flying.monkey.body)).toBeGreaterThan(0);
    });
});
