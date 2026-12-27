import { describe, expect, it } from 'vitest';
import { Clock } from '../../../../assets/game/clock/clock';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import {
    deliveredAt,
    deliveryTime,
} from '../../../../assets/game/physics/delivery';
import { traitsOf } from '../../../../assets/game/physics/kinds';
import {
    PhysicsWorld,
    STEP,
    type PieceSpec,
} from '../../../../assets/game/physics/world';

// The pieces the world flies home by itself. A page 1000 px wide whose ground starts at 700.
const spec = (id: number, x: number, y: number): PieceSpec => ({
    id,
    kind: 'block',
    traits: traitsOf('block', {}),
    x,
    y,
    width: 100,
    height: 40,
});

interface Harness {
    world: PhysicsWorld;
    advance: (steps: number) => void;
    restored: number[];
    freed: number[];
}

// Piece 1 lies loose on the floor under its home.
const setup = (specs: PieceSpec[] = [spec(1, 500, 300)]): Harness => {
    const events = new EventBus<GameEvents>();
    const clock = new Clock();
    const restored: number[] = [];
    const freed: number[] = [];
    const world = new PhysicsWorld({ width: 1000, floor: 700 }, specs, {
        events,
        clock,
        random: (): number => 0.5,
        reducedMotion: false,
    });
    const advance = (steps: number): void => {
        for (let i = 0; i < steps; i++) {
            clock.tick(STEP);
            world.step(STEP);
        }
    };
    world.grab(1, { x: 500, y: 300 });
    world.release({ x: 0, y: 0 });
    advance(200);
    events.on('item.restored', ({ id }) => restored.push(id));
    events.on('item.freed', ({ id }) => freed.push(id));
    return { world, advance, restored, freed };
};

describe('a piece sent home', () => {
    it('flies there from where it lies, turned as it is, and is pinned as it arrives', () => {
        const { world, advance, restored } = setup();
        world.take(1);
        world.carry(1, { x: 200, y: 600 }, 1);
        const flight = {
            from: { x: 200, y: 600, angle: 1 },
            home: { x: 500, y: 300 },
            path: 'arc',
        } as const;
        const steps = Math.ceil(deliveryTime(flight) / STEP);

        expect(world.send(1, 'arc')).toBe(true);
        advance(10);

        const { x, y, angle } = deliveredAt(flight, 10 * STEP);
        const at = world.piece(1);
        expect(at?.position.x).toBeCloseTo(x);
        expect(at?.position.y).toBeCloseTo(y);
        expect(at?.angle).toBeCloseTo(angle);
        advance(steps - 11);
        expect(restored).toEqual([]);
        advance(1);
        expect(restored).toEqual([1]);
        expect(world.piece(1)).toMatchObject({
            position: { x: 500, y: 300 },
            angle: 0,
            pinned: true,
            taken: false,
        });
        advance(100);
        expect(restored).toEqual([1]);
    });

    it('is out of the monkey’s reach, collides with nothing and keeps the loop going', () => {
        // Piece 2 is pinned half way.
        const { world, advance, freed } = setup([
            spec(1, 500, 300),
            spec(2, 350, 490),
        ]);
        expect(world.resting).toBe(true);
        world.take(1);
        world.carry(1, { x: 200, y: 680 });

        world.send(1, 'straight');

        expect(world.flying).toEqual([1]);
        expect(world.resting).toBe(false);
        expect(world.loose()).toEqual([]);
        expect(world.take(1)).toBe(false);
        expect(world.allHome()).toBe(false);
        advance(30);
        expect(world.resting).toBe(false);
        advance(60);
        expect(world.piece(1)?.pinned).toBe(true);
        expect(world.flying).toEqual([]);
        expect(world.resting).toBe(true);
        expect(freed).toEqual([]);
    });

    it('is a loose one, sent once: not one at home, in the hand or unknown', () => {
        const { world } = setup([spec(1, 500, 300), spec(2, 200, 300)]);

        expect(world.send(2, 'arc')).toBe(false);
        expect(world.send(7, 'arc')).toBe(false);
        world.grab(1, { x: 500, y: 680 });
        expect(world.send(1, 'arc')).toBe(false);
        world.release({ x: 0, y: 0 });
        expect(world.send(1, 'arc')).toBe(true);
        expect(world.send(1, 'arc')).toBe(false);
    });

    it('is home at once when it is restored on the way', () => {
        const { world, advance, restored } = setup();
        world.send(1, 'arc');
        advance(5);

        world.restore(1);
        advance(100);

        expect(restored).toEqual([1]);
    });

    it('is forgotten when the page is measured again', () => {
        const { world, advance, restored } = setup();
        world.send(1, 'arc');

        world.dispose();
        advance(100);

        expect(restored).toEqual([]);
    });
});

describe('a flight broken in the air', () => {
    // Sent, and 10 steps on its way: some 150 px over the floor.
    const inFlight = (): Harness => {
        const harness = setup();
        harness.world.send(1, 'arc');
        harness.advance(10);
        return harness;
    };
    const falls = ({ world, advance, restored }: Harness): void => {
        expect(world.piece(1)?.taken).toBe(false);
        advance(200);
        expect(restored).toEqual([]);
        expect(world.piece(1)?.pinned).toBe(false);
    };

    it('is caught by the hand, which can drop it', () => {
        const harness = inFlight();
        const at = harness.world.piece(1)?.position ?? { x: 0, y: 0 };

        expect(harness.world.grab(1, at)).toBe(true);
        expect(harness.world.pieceHeld).toBe(true);
        harness.world.release({ x: 0, y: 0 });

        falls(harness);
        expect(harness.world.loose()).toHaveLength(1);
    });

    // On touch the grab comes 450 ms after the press, with the point where the press began.
    it('is not caught where it was before it left, on its way or home', () => {
        const pressed = { x: 500, y: 680 };
        const { world, advance, restored } = setup();
        world.send(1, 'arc');
        advance(27);

        expect(world.piece(1)?.taken).toBe(true);
        expect(world.grab(1, pressed)).toBe(false);
        expect(world.pieceHeld).toBe(false);
        advance(100);

        expect(restored).toEqual([1]);
        expect(world.grab(1, pressed)).toBe(false);
        expect(world.piece(1)?.pinned).toBe(true);
    });

    it('is not caught by a hand that holds something else', () => {
        const harness = setup([spec(1, 500, 300), spec(2, 200, 300)]);
        harness.world.send(1, 'arc');
        harness.world.grab(2, { x: 200, y: 300 });

        expect(harness.world.grab(1, { x: 500, y: 680 })).toBe(false);
        harness.advance(100);

        expect(harness.restored).toEqual([1]);
    });

    it('is thrown by a blast in reach, and flies on past one that is not', () => {
        const blast = (x: number): Harness => {
            const harness = setup();
            harness.world.placeBomb({ x, y: 600 });
            harness.advance(80);
            harness.world.send(1, 'arc');
            harness.advance(15);
            return harness;
        };
        const thrown = blast(400);
        expect(thrown.world.piece(1)?.taken).toBe(false);
        falls(thrown);

        const far = blast(950);
        expect(far.world.piece(1)?.taken).toBe(true);
        far.advance(100);
        expect(far.restored).toEqual([1]);
    });

    it('is swept up by a tornado in reach, and flies on past one that is not', () => {
        const swept = inFlight();
        swept.world.startTornado(600);
        swept.advance(1);
        expect(swept.world.piece(1)?.taken).toBe(false);

        const far = inFlight();
        far.world.startTornado(900);
        far.advance(100);
        expect(far.restored).toEqual([1]);
    });

    it('floats off when gravity goes, and falls when it comes back', () => {
        const harness = inFlight();
        const { y } = harness.world.piece(1)?.position ?? { y: 0 };

        harness.world.setZeroGravity(true);
        harness.advance(60);
        expect(harness.world.piece(1)?.taken).toBe(false);
        expect(harness.world.piece(1)?.position.y).toBeLessThan(y);

        harness.world.send(1, 'straight');
        harness.advance(1);
        harness.world.setZeroGravity(false);
        falls(harness);
    });
});
