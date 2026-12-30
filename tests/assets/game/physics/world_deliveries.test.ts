import { describe, expect, it } from 'vitest';
import {
    deliveredAt,
    deliveryTime,
} from '../../../../assets/game/physics/delivery';
import { STEP, type PieceSpec } from '../../../../assets/game/physics/world';
import {
    lay,
    loosen,
    positionOf,
    setup,
    spec,
    type Harness,
} from './world_fixture';

// The pieces the world flies home by itself.
interface DeliveryHarness extends Harness {
    restored: number[];
    freed: number[];
}

// Piece 1 lies loose on the floor under its home.
const withLoose = (specs?: PieceSpec[]): DeliveryHarness => {
    const harness = setup(specs && { specs });
    const restored: number[] = [];
    const freed: number[] = [];
    loosen(harness.world, 1);
    harness.advance(200);
    harness.bus.on('item.restored', ({ id }) => restored.push(id));
    harness.bus.on('item.freed', ({ id }) => freed.push(id));
    return { ...harness, restored, freed };
};

describe('a piece sent home', () => {
    it('flies there from where it lies, turned as it is, and is pinned as it arrives', () => {
        const { world, advance, restored } = withLoose();
        world.take(1);
        world.carry(1, { x: 200, y: 600 }, 1);
        const flight = {
            from: { x: 200, y: 600, angle: 1 },
            home: { x: 500, y: 300 },
            path: 'arc',
            radius: 20,
            foot: 620,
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

    it('stands up before it hops, but arcs home when caught in the air', () => {
        // Let go in the air 300 px from its home, then called.
        const across = (steps: number): number => {
            const { world, advance } = setup();
            loosen(world, 1);
            lay(world, 1, { x: 200, y: 300 });
            advance(steps);
            const { x } = positionOf(world, 1);
            world.send(1, 'hop');
            advance(10);
            return positionOf(world, 1).x - x;
        };

        expect(across(200)).toBeCloseTo(0);
        expect(across(10)).toBeGreaterThan(1);
    });

    it('takes any other path from the air', () => {
        const { world, advance } = setup();
        loosen(world, 1);
        lay(world, 1, { x: 200, y: 300 });
        advance(10);
        const { x, y } = positionOf(world, 1);
        world.send(1, 'straight');
        advance(10);

        const at = deliveredAt(
            {
                from: { x, y, angle: 0 },
                home: { x: 500, y: 300 },
                path: 'straight',
                radius: 20,
                foot: y + 20,
            },
            10 * STEP,
        );
        expect(positionOf(world, 1).x).toBeCloseTo(at.x);
        expect(positionOf(world, 1).y).toBeCloseTo(at.y);
    });

    it('rolls along the floor by its own height, then hops', () => {
        const { world, advance } = withLoose();
        world.take(1);
        world.carry(1, { x: 200, y: 680 });

        world.send(1, 'roll');
        advance(1);

        // 300 px on a radius of 20 is 2.4 turns: two bring it home upright.
        const start = world.piece(1);
        expect(start?.position.y).toBe(680);
        expect(start?.angle).toBeLessThan(-3.8 * Math.PI);
        expect(start?.angle).toBeGreaterThan(-4 * Math.PI);
    });

    it('is out of the monkey’s reach, collides with nothing and keeps the loop going', () => {
        // Piece 2 is pinned half way.
        const { world, advance, freed } = withLoose([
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
        const { world } = withLoose([spec(1, 500, 300), spec(2, 200, 300)]);

        expect(world.send(2, 'arc')).toBe(false);
        expect(world.send(7, 'arc')).toBe(false);
        world.grab(1, { x: 500, y: 680 });
        expect(world.send(1, 'arc')).toBe(false);
        world.release({ x: 0, y: 0 });
        expect(world.send(1, 'arc')).toBe(true);
        expect(world.send(1, 'arc')).toBe(false);
    });

    it('is said to be caught when the hand takes it on the way, and only then', () => {
        const { world, advance, bus } = withLoose();
        const heard: unknown[] = [];
        bus.onAny((name, payload) => {
            if (name.startsWith('item.')) {
                heard.push([name, payload]);
            }
        });
        const lying = positionOf(world, 1);
        world.grab(1, lying);
        expect(heard).toEqual([
            [
                'item.grabbed',
                { id: 1, kind: 'block', at: lying, ofName: false },
            ],
        ]);
        world.release({ x: 0, y: 0 });
        world.send(1, 'arc');
        advance(5);
        heard.length = 0;
        const flying = positionOf(world, 1);

        world.grab(1, flying);

        expect(heard).toEqual([
            ['item.caught', { id: 1, kind: 'block' }],
            [
                'item.grabbed',
                { id: 1, kind: 'block', at: flying, ofName: false },
            ],
        ]);
    });

    it('is home at once when it is restored on the way', () => {
        const { world, advance, restored } = withLoose();
        world.send(1, 'arc');
        advance(5);

        world.restore(1);
        advance(100);

        expect(restored).toEqual([1]);
    });

    it('is forgotten when the page is measured again', () => {
        const { world, advance, restored } = withLoose();
        world.send(1, 'arc');

        world.dispose();
        advance(100);

        expect(restored).toEqual([]);
    });
});

describe('a piece that stops astray', () => {
    const stop = { x: 700, y: 200, angle: 0.4 };
    // It is there, and stays for 2 s.
    const astray = (): DeliveryHarness => {
        const harness = withLoose();
        harness.world.send(1, 'disc', { stop });
        expect(harness.world.astray(1)).toBe(false);
        harness.advance(60);
        expect(harness.world.astray(1)).toBe(true);
        return harness;
    };

    it('is on its way home all along: out of reach, not home, and the loop goes on', () => {
        const { world, advance, restored } = astray();

        expect(world.piece(1)).toMatchObject({
            position: { x: 700, y: 200 },
            angle: 0.4,
            pinned: false,
        });
        expect(world.flying).toEqual([1]);
        expect(world.loose()).toEqual([]);
        expect(world.resting).toBe(false);
        expect(world.take(1)).toBe(false);
        advance(60);
        expect(restored).toEqual([]);
        advance(120);
        expect(restored).toEqual([1]);
        expect(world.piece(1)).toMatchObject({
            position: { x: 500, y: 300 },
            angle: 0,
        });
    });

    it('goes home at once when it is sent, and only once', () => {
        const { world, advance, restored } = astray();

        expect(world.send(1, 'straight')).toBe(true);
        expect(world.astray(1)).toBe(false);
        expect(world.send(1, 'straight')).toBe(false);
        advance(30);

        expect(restored).toEqual([1]);
    });

    it('is caught by the hand like any other in the air', () => {
        const { world, advance, restored } = astray();

        expect(world.grab(1, { x: 700, y: 200 })).toBe(true);
        world.release({ x: 0, y: 0 });
        advance(300);

        expect(restored).toEqual([]);
        expect(world.loose()).toHaveLength(1);
    });
});

describe('a flight broken in the air', () => {
    // Sent, and 10 steps on its way: some 150 px over the floor.
    const inFlight = (): DeliveryHarness => {
        const harness = withLoose();
        harness.world.send(1, 'arc');
        harness.advance(10);
        return harness;
    };
    const falls = ({ world, advance, restored }: DeliveryHarness): void => {
        expect(world.piece(1)?.taken).toBe(false);
        advance(200);
        expect(restored).toEqual([]);
        expect(world.piece(1)?.pinned).toBe(false);
    };

    it('is caught by the hand, which can drop it', () => {
        const harness = inFlight();
        const at = positionOf(harness.world, 1);

        expect(harness.world.grab(1, at)).toBe(true);
        expect(harness.world.pieceHeld).toBe(true);
        harness.world.release({ x: 0, y: 0 });

        falls(harness);
        expect(harness.world.loose()).toHaveLength(1);
    });

    // On touch the grab comes 450 ms after the press, with the point where the press began.
    it('is not caught where it was before it left, on its way or home', () => {
        const pressed = { x: 500, y: 680 };
        const { world, advance, restored } = withLoose();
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
        const harness = withLoose([spec(1, 500, 300), spec(2, 200, 300)]);
        harness.world.send(1, 'arc');
        harness.world.grab(2, { x: 200, y: 300 });

        expect(harness.world.grab(1, { x: 500, y: 680 })).toBe(false);
        harness.advance(100);

        expect(harness.restored).toEqual([1]);
    });

    it('is thrown by a blast in reach, and flies on past one that is not', () => {
        const blast = (x: number): DeliveryHarness => {
            const harness = withLoose();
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
        const { y } = positionOf(harness.world, 1);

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
