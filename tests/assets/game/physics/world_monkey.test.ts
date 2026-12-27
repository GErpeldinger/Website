import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import type { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import { MONKEY } from '../../../../assets/game/physics/world';
import {
    loosen,
    setup,
    spec,
    withMonkey,
    type MonkeyHarness,
} from './world_fixture';

// The world's monkey: his body among the pieces.
// The world's monkey: his body among the pieces, the hand, the bombs.
describe('adding the monkey', () => {
    it('stands him on the floor where he is told to, and keeps him there', () => {
        const { world, monkey, advance } = withMonkey();

        advance(60);

        expect(world.monkey).toBe(monkey);
        expect(monkey.position.x).toBeCloseTo(300, 1);
        expect(monkey.position.y).toBeCloseTo(665, 0);
        expect(monkey.grounded).toBe(true);
    });

    it('has none until he is added', () => {
        const { world } = setup({ specs: [] });

        expect(world.monkey).toBeUndefined();
    });

    it('puts him within the walls, as far as his body fits', () => {
        expect(withMonkey({ monkeyAt: 5 }).monkey.position.x).toBe(20);
        expect(withMonkey({ monkeyAt: 20 }).monkey.position.x).toBe(20);
        expect(withMonkey({ monkeyAt: 995 }).monkey.position.x).toBe(980);
        expect(withMonkey({ monkeyAt: 980 }).monkey.position.x).toBe(980);
        expect(withMonkey({ monkeyAt: 500 }).monkey.position.x).toBe(500);
    });

    it('leaves the page at rest once he has settled', () => {
        const { world, advance } = withMonkey();

        expect(world.resting).toBe(true);
        advance(60);
        expect(world.resting).toBe(true);
    });

    it('keeps the loop going while he moves', () => {
        const { world, monkey, advance } = withMonkey();
        monkey.goTo(600, 3);

        advance(20);

        expect(world.resting).toBe(false);
    });

    it('knows the walls around him', () => {
        const { world } = withMonkey();

        expect(world.bounds).toEqual({ width: 1000, floor: 700 });
    });
});

describe('a piece he carries, while the page goes on', () => {
    const carried = (): MonkeyHarness => {
        const harness = withMonkey({ specs: [spec(1, 400, 300)] });
        loosen(harness.world, 1);
        harness.world.take(1);
        harness.world.carry(1, { x: 400, y: 640 });
        return harness;
    };

    it('is not thrown by a bomb, so the page comes to rest and a drop starts from rest', () => {
        const { world, advance } = carried();
        // 250 px from the piece, within the blast, and out of the monkey's reach.
        world.placeBomb({ x: 650, y: 680 });

        advance(120);

        expect(world.resting).toBe(true);
        world.letGo(1);
        advance(1);
        expect(world.piece(1)?.position.x).toBeCloseTo(400, 0);
        expect(world.piece(1)?.position.y).toBeCloseTo(640, 0);
    });

    it('does not float away when gravity goes, and drops from rest', () => {
        const { world, advance } = carried();

        world.setZeroGravity(true);
        advance(30);
        expect(world.piece(1)?.position.y).toBeCloseTo(640, 0);
        world.letGo(1);
        advance(1);

        expect(world.piece(1)?.position.x).toBeCloseTo(400, 0);
        expect(world.piece(1)?.position.y).toBeCloseTo(640, 0);
    });

    it('is not swept away by a tornado', () => {
        const { world, advance } = carried();

        world.startTornado(400);
        advance(60);

        expect(world.piece(1)?.position).toEqual({ x: 400, y: 640 });
    });
});

describe('passing through the loose pieces', () => {
    const LOOSE = 8;
    // A loose piece lying on the floor at x = 600, 100 wide.
    const lying = (): MonkeyHarness => {
        const harness = withMonkey({ specs: [spec(1, 600, 680)] });
        loosen(harness.world, 1);
        harness.advance(60);
        return harness;
    };
    const mask = (monkey: MonkeyBody): number =>
        monkey.body.collisionFilter.mask ?? 0;

    it('walks through it without moving it', () => {
        const { world, monkey, advance } = lying();
        const before = world.piece(1)?.position ?? { x: 0, y: 0 };

        monkey.passThrough(true);
        monkey.goTo(800, 3);
        advance(200);

        expect(monkey.position.x).toBeGreaterThan(780);
        expect(monkey.position.y).toBeCloseTo(665, 0);
        expect(world.piece(1)?.position.x).toBeCloseTo(before.x, 1);
    });

    it('pushes it when he does not pass', () => {
        const { world, monkey, advance } = lying();
        const before = world.piece(1)?.position.x ?? 0;

        monkey.goTo(800, 3);
        advance(120);

        expect(
            Math.abs((world.piece(1)?.position.x ?? 0) - before),
        ).toBeGreaterThan(5);
    });

    it('goes out of the page by a side like any walk, the walls being no obstacle to him', () => {
        const { monkey, advance } = lying();

        monkey.passThrough(true);
        monkey.goTo(2000, 6.5);
        advance(300);

        expect(monkey.position.x).toBeGreaterThan(1010);
    });

    it('waits until he is clear of the pieces to collide with them again', () => {
        const { world, monkey, advance } = lying();
        const before = world.piece(1)?.position ?? { x: 0, y: 0 };
        monkey.passThrough(true);
        monkey.goTo(600, 3);
        advance(200);
        expect(Math.abs(monkey.position.x - 600)).toBeLessThanOrEqual(10);

        monkey.passThrough(false);
        advance(30);

        expect(mask(monkey) & LOOSE).toBe(0);
        expect(world.piece(1)?.position.x).toBeCloseTo(before.x, 1);

        Body.setPosition(monkey.body, { x: 300, y: 665 });
        advance(1);

        expect(mask(monkey) & LOOSE).toBe(LOOSE);
    });

    it('collides again on the next step when no piece is under him', () => {
        const { world, monkey, advance } = lying();
        monkey.passThrough(true);
        monkey.passThrough(false);

        advance(1);
        expect(mask(monkey) & LOOSE).toBe(LOOSE);
        expect(world.piece(1)?.pinned).toBe(false);
    });
});

// In zero gravity everything floats in view: the ceiling and the side walls close on him too.
describe('the walls in zero gravity', () => {
    const sideBit = (monkey: MonkeyBody): number =>
        (monkey.body.collisionFilter.mask ?? 0) & 2;

    it('keep him under the ceiling, where he floats, with no exit', () => {
        const { world, monkey, advance, events } = withMonkey();
        world.setZeroGravity(true);
        Body.setVelocity(monkey.body, { x: 0, y: -8 });

        advance(300);

        expect(monkey.position.y).toBeGreaterThan(30);
        expect(events('monkey.left')).toEqual([]);
    });

    it('close on him once the gravity is off and his whole body is inside, and open when it is back', () => {
        const { world, monkey, advance } = withMonkey();
        expect(sideBit(monkey)).toBe(0);

        world.setZeroGravity(true);
        advance(1);
        expect(sideBit(monkey)).toBe(2);

        world.setZeroGravity(false);
        advance(1);
        expect(sideBit(monkey)).toBe(0);
    });

    it('wait for him to be in when the gravity goes off while he is out, then close', () => {
        const { world, monkey, advance } = withMonkey();
        Body.setPosition(monkey.body, { x: 400, y: -5000 });
        Body.setVelocity(monkey.body, { x: 0, y: 0 });

        world.setZeroGravity(true);
        advance(5);
        expect(sideBit(monkey)).toBe(0);

        Body.setPosition(monkey.body, { x: 400, y: 300 });
        advance(1);
        expect(sideBit(monkey)).toBe(2);
    });

    it.each([
        ['his left side just on the wall', 20, 300],
        ['his right side just on the wall', 980, 300],
        ['his head just under the ceiling', 400, 35],
    ])('close while %s', (_name, x, y) => {
        const { world, monkey, advance } = withMonkey();
        world.setZeroGravity(true);
        Body.setPosition(monkey.body, { x, y });
        Body.setVelocity(monkey.body, { x: 0, y: 0 });

        advance(1);

        expect(sideBit(monkey)).toBe(2);
    });

    it.each([
        ['his left side', 19, 300],
        ['his right side', 981, 300],
        ['his head', 400, 34],
    ])('do not close while %s is past them', (_name, x, y) => {
        const { world, monkey, advance } = withMonkey();
        world.setZeroGravity(true);
        Body.setPosition(monkey.body, { x, y });
        Body.setVelocity(monkey.body, { x: 0, y: 0 });

        advance(1);

        expect(sideBit(monkey)).toBe(0);
    });
});

describe('whether he is free', () => {
    it('is in the page and not in the visitor’s hand', () => {
        const { world } = withMonkey();

        expect(world.monkeyFree).toBe(true);
    });

    it('is not while the visitor holds him', () => {
        const { world } = withMonkey();
        world.grab(MONKEY, { x: 300, y: 665 });

        expect(world.monkeyFree).toBe(false);
    });

    it('is not once he is out of the page', () => {
        const { world } = withMonkey();
        if (world.monkey) {
            Body.setPosition(world.monkey.body, { x: 300, y: -100 });
        }

        expect(world.monkeyFree).toBe(false);
    });
});

describe('his own jump', () => {
    it('is no fall to be hurt by when he lands on the floor', () => {
        const { world, advance, events } = withMonkey();
        advance(30);

        world.monkey?.launch(0, -12);
        advance(120);

        expect(events('monkey.hit')).toEqual([]);
        expect(world.monkey?.grounded).toBe(true);
        expect(world.monkey?.tumbling).toBe(false);
    });

    it('ends in the air when a blast throws him mid-jump', () => {
        const { world, advance } = withMonkey();
        advance(30);
        world.placeBomb({ x: 300, y: 690 });
        advance(50);
        world.monkey?.launch(0, -14);
        expect(world.monkey?.leaping).toBe(true);

        while (world.bombs().length > 0) {
            advance(1);
        }

        // Still in the air, thrown by the blast: not a leap of his any more.
        expect(world.monkey?.grounded).toBe(false);
        expect(world.monkey?.leaping).toBe(false);
    });

    it('is a fall when he was merely dropped from as high', () => {
        const { world, advance, events } = withMonkey();
        advance(30);

        if (world.monkey) {
            Body.setPosition(world.monkey.body, { x: 300, y: 300 });
            Body.setVelocity(world.monkey.body, { x: 0, y: -12 });
        }
        advance(240);

        expect(events('monkey.hit')).not.toEqual([]);
    });
});
