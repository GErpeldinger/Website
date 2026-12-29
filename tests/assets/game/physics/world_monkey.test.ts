import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { traitsOf } from '../../../../assets/game/physics/kinds';
import type { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import { MONKEY, type PieceSpec } from '../../../../assets/game/physics/world';
import {
    loosen,
    positionOf,
    put,
    setup,
    solid,
    spec,
    withMonkey,
    type MonkeyHarness,
} from './world_fixture';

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

    it('puts him clear of a notch', () => {
        const at = (monkeyAt: number): number =>
            withMonkey({
                bounds: { width: 1000, floor: 700, inset: 47 },
                monkeyAt,
            }).monkey.position.x;

        expect(at(5)).toBe(67);
        expect(at(995)).toBe(933);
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
    // A loose piece lying on the floor at x = 600, 100 wide.
    const lying = (): MonkeyHarness => {
        const harness = withMonkey({ specs: [spec(1, 600, 680)] });
        loosen(harness.world, 1);
        harness.advance(60);
        return harness;
    };

    it('walks through it without moving it', () => {
        const { world, monkey, advance } = lying();
        const before = positionOf(world, 1);

        monkey.passThrough(true);
        monkey.goTo(800, 3);
        advance(200);

        expect(monkey.position.x).toBeGreaterThan(780);
        expect(monkey.position.y).toBeCloseTo(665, 0);
        expect(world.piece(1)?.position.x).toBeCloseTo(before.x, 1);
    });

    it('pushes it when he does not pass', () => {
        const { world, monkey, advance } = lying();
        const before = positionOf(world, 1).x;

        monkey.goTo(800, 3);
        advance(120);

        expect(Math.abs(positionOf(world, 1).x - before)).toBeGreaterThan(5);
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
        const before = positionOf(world, 1);
        monkey.passThrough(true);
        monkey.goTo(600, 3);
        advance(200);
        expect(Math.abs(monkey.position.x - 600)).toBeLessThanOrEqual(10);

        monkey.passThrough(false);
        advance(30);

        expect(solid(monkey)).toBe(false);
        expect(world.piece(1)?.position.x).toBeCloseTo(before.x, 1);

        Body.setPosition(monkey.body, { x: 300, y: 665 });
        advance(1);

        expect(solid(monkey)).toBe(true);
    });

    it('collides again on the next step when no piece is under him', () => {
        const { world, monkey, advance } = lying();
        monkey.passThrough(true);
        monkey.passThrough(false);

        advance(1);
        expect(solid(monkey)).toBe(true);
        expect(world.piece(1)?.pinned).toBe(false);
    });

    it('collides again though he stands on the page: what is thrown at him there strikes him', () => {
        const { world, monkey, advance, events } = withMonkey({
            specs: [
                spec(1, 300, 400, { width: 300, height: 40 }),
                spec(2, 600, 330),
            ],
        });
        put(monkey, { x: 300, y: 345 });
        advance(30);
        expect(monkey.position.y).toBeCloseTo(345, 0);
        monkey.passThrough(true);
        monkey.passThrough(false);
        advance(1);

        loosen(world, 2, { x: -15, y: -2 });
        advance(30);

        expect(events('monkey.hit')[0]?.against).toBe('piece');
    });
});

describe('a held piece slammed onto him', () => {
    it('leaves him on the floor, not under it, with another piece in between', () => {
        const { world, monkey, advance } = withMonkey({
            monkeyAt: 660,
            specs: [
                spec(1, 700, 200, { width: 360, height: 140 }),
                spec(2, 620, 610, { width: 80, height: 40 }),
            ],
        });
        loosen(world, 2);
        advance(5);
        world.grab(1, { x: 700, y: 200 });

        // The pointer goes down on them between two frames.
        world.drag({ x: 680, y: 600 });
        advance(10);

        expect(monkey.position.y).toBeLessThan(700);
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
        put(monkey, { x: 400, y: -5000 });

        world.setZeroGravity(true);
        advance(5);
        expect(sideBit(monkey)).toBe(0);

        Body.setPosition(monkey.body, { x: 400, y: 300 });
        advance(1);
        expect(sideBit(monkey)).toBe(2);
    });

    it.each([
        ['close with his left side just on the wall', 20, 300, 2],
        ['close with his right side just on the wall', 980, 300, 2],
        ['close with his head just under the ceiling', 400, 35, 2],
        ['stay open while his left side is past them', 19, 300, 0],
        ['stay open while his right side is past them', 981, 300, 0],
        ['stay open while his head is past them', 400, 34, 0],
    ])('%s', (_what, x, y, side) => {
        const { world, monkey, advance } = withMonkey();
        world.setZeroGravity(true);
        put(monkey, { x, y });

        advance(1);

        expect(sideBit(monkey)).toBe(side);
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
        const { world, monkey } = withMonkey();
        Body.setPosition(monkey.body, { x: 300, y: -100 });

        expect(world.monkeyFree).toBe(false);
    });
});

// A name like the home page's at 1280 px, its two lines touching: [x, width] of each letter, 106 px
// high. The page itself is in world_home.test.ts.
const GUILLAUME = [
    [85, 71],
    [152, 62],
    [197, 29],
    [226, 29],
    [255, 29],
    [298, 58],
    [358, 62],
    [434, 91],
    [508, 58],
] as const;
const ERPELDINGER = [
    [79, 58],
    [129, 43],
    [182, 62],
    [241, 58],
    [285, 29],
    [330, 63],
    [376, 29],
    [422, 62],
    [482, 60],
    [541, 58],
    [592, 43],
] as const;
const A = 5;
const ON_THE_FLOOR = 708 - 35;

const onTheName = (): MonkeyHarness =>
    withMonkey({
        bounds: { width: 1280, floor: 708 },
        monkeyAt: 1000,
        specs: [
            ...GUILLAUME.map(([x, width]) => ({ x, y: 245, width })),
            ...ERPELDINGER.map(([x, width]) => ({ x, y: 351, width })),
        ].map(({ x, y, width }, id) =>
            spec(id, x, y, {
                kind: 'letter',
                traits: traitsOf('letter', {}),
                width,
                height: 106,
            }),
        ),
    });

const LINES = { first: 192, second: 298 };

// Where his soles are once he stands still.
const standsAt = ({ monkey, advance }: MonkeyHarness): number => {
    advance(150);
    expect(monkey.grounded).toBe(true);
    expect(monkey.body.speed).toBeLessThan(0.2);
    return monkey.soles.y;
};

describe('getting out of the letters', () => {
    it('stays where he is, in front of the one put back there', () => {
        const harness = onTheName();
        const { world, monkey, events, advance } = harness;
        loosen(world, A);
        world.take(A);
        // In the gap it left, on the line below.
        put(monkey, { x: 298, y: 262 });
        advance(4);
        expect(monkey.soles.y).toBeCloseTo(LINES.second, 0);

        world.restore(A);

        expect(standsAt(harness)).toBeCloseTo(LINES.second, 0);
        expect(monkey.position.x).toBeCloseTo(298, 0);
        expect(world.allHome()).toBe(true);
        expect(events('item.freed').map(({ id }) => id)).toEqual([A]);
        expect(world.resting).toBe(true);
    });

    // Three low pieces side by side on the floor, the middle one put back around him.
    const putBackAroundHim = (): MonkeyHarness => {
        const low = (id: number, x: number): ReturnType<typeof spec> =>
            spec(id, x, ON_THE_FLOOR, { width: 60, height: 40 });
        const harness = withMonkey({
            specs: [low(0, 240), low(1, 300), low(2, 360)],
        });
        const { world, monkey, advance } = harness;
        loosen(world, 1);
        world.take(1);
        put(monkey, { x: 300, y: ON_THE_FLOOR });
        advance(4);

        world.restore(1);
        return harness;
    };

    it('goes in front of the one put back around him on the floor, and out over its neighbours', () => {
        const { world, monkey, advance } = putBackAroundHim();
        advance(3);

        monkey.goTo(500, 3);
        advance(400);
        expect(monkey.position.x).toBeGreaterThan(480);
        expect(world.allHome()).toBe(true);
    });

    it('stays in front of it with nowhere to go, and the page comes to rest', () => {
        const { world, monkey, advance } = putBackAroundHim();

        advance(600);

        expect(monkey.position.x).toBeCloseTo(300, 0);
        expect(world.resting).toBe(true);
    });

    it.each([
        [130, LINES.first],
        [170, LINES.first],
        [180, LINES.second],
        [220, LINES.second],
        [262, LINES.second],
        [300, 708],
        [355, 708],
    ])(
        'comes down on the next edge when the hand slides him in between them and lets go (y %i)',
        (y, lands) => {
            const harness = onTheName();
            const { world, monkey, events, advance } = harness;
            put(monkey, { x: 340, y: ON_THE_FLOOR });
            world.grab(MONKEY, { x: 340, y: ON_THE_FLOOR });
            for (let to = ON_THE_FLOOR; to > y; to -= 3) {
                world.drag({ x: 340, y: to });
                advance(1);
            }
            world.drag({ x: 340, y });
            advance(30);
            world.release({ x: 0, y: 0 });

            expect(standsAt(harness)).toBeCloseTo(lands, 0);
            expect(events('item.freed')).toEqual([]);
        },
    );

    it('stays on top of them when he lands there, and walks along', () => {
        const { monkey, advance } = onTheName();
        put(monkey, { x: 500, y: 100 });
        advance(60);
        expect(monkey.position.y).toBeCloseTo(192 - 35, 0);

        monkey.goTo(200, 3);
        advance(60);

        expect(monkey.position.x).toBeLessThan(340);
        expect(monkey.position.y).toBeCloseTo(192 - 35, 0);
    });

    it('stops over the spot he walks to, on what bears him', () => {
        const harness = onTheName();
        const { monkey } = harness;
        put(monkey, { x: 300, y: 157 });
        monkey.goTo(400, 3);

        expect(standsAt(harness)).toBeCloseTo(LINES.first, 0);
        expect(Math.abs(monkey.position.x - 400)).toBeLessThanOrEqual(10);
    });

    it('walks out of a gap in front of its sides, on the line below', () => {
        const harness = onTheName();
        const { world, monkey, events, advance } = harness;
        loosen(world, A);
        world.take(A);
        put(monkey, { x: 298, y: 262 });
        monkey.goTo(500, 3);
        for (let step = 0; step < 90; step++) {
            advance(1);
            expect(monkey.soles.y).toBeLessThan(LINES.second + 2);
        }

        expect(monkey.position.x).toBeGreaterThan(480);
        expect(events('item.freed').map(({ id }) => id)).toEqual([A]);
    });

    // The letters he fits in the place of, and those he only jams in.
    it.each([...GUILLAUME.keys()].slice(1, -1))(
        'comes down from the hole of letter %i, where the hand slid him',
        (id) => {
            const harness = onTheName();
            const { world, monkey, events, advance } = harness;
            const { x } = positionOf(world, id);
            loosen(world, id);
            world.take(id);
            put(monkey, { x, y: 100 });
            world.grab(MONKEY, { x, y: 100 });
            for (let y = 100; y < 250; y += 2) {
                world.drag({ x, y });
                advance(1);
            }
            advance(30);
            world.release({ x: 0, y: 0 });

            expect(standsAt(harness)).toBeCloseTo(LINES.second, 0);
            expect(events('item.freed').map((freed) => freed.id)).toEqual([id]);
        },
    );

    it.each([-1.2, -0.6, 0.6, 1.2])(
        'does not stay jammed at an angle of %f between two of them',
        (angle) => {
            const harness = onTheName();
            const { world, monkey } = harness;
            loosen(world, A);
            world.take(A);
            put(monkey, { x: 298, y: 215 });
            Body.setAngle(monkey.body, angle);

            expect([LINES.first, LINES.second]).toContain(
                Math.round(standsAt(harness)),
            );
        },
    );

    it.each([30, 36, 39])(
        'drops at once from between two walls %i px apart, with nothing under him',
        (gap) => {
            const wall = { width: 100, height: 100 };
            const { monkey, events, advance } = withMonkey({
                specs: [
                    spec(1, 350 - gap / 2, 300, wall),
                    spec(2, 450 + gap / 2, 300, wall),
                ],
            });
            put(monkey, { x: 400, y: 300 }, { x: 0, y: 4 });

            advance(100);

            expect(monkey.onFloor).toBe(true);
            expect(monkey.position.x).toBeCloseTo(400, 0);
            expect(events('item.freed')).toEqual([]);
        },
    );

    it.each([-3, -1.5, 0.8, 2.4, 40])(
        'stands up on top of them when he falls there turned by %f, and rests',
        (angle) => {
            const { world, monkey, advance } = onTheName();
            put(monkey, { x: 400, y: 20 }, { x: 0, y: 6 });
            Body.setAngle(monkey.body, angle);

            advance(240);

            expect(monkey.position.y).toBeCloseTo(192 - 35, 0);
            expect(monkey.angle).toBeCloseTo(0, 1);
            expect(world.resting).toBe(true);
        },
    );
});

describe('his own jump', () => {
    it('is no fall to be hurt by when he lands on the floor', () => {
        const { monkey, advance, events } = withMonkey();
        advance(30);

        monkey.launch(0, -12);
        advance(120);

        expect(events('monkey.hit')).toEqual([]);
        expect(monkey.grounded).toBe(true);
        expect(monkey.tumbling).toBe(false);
    });

    it('ends in the air when a blast throws him mid-jump', () => {
        const { world, monkey, advance } = withMonkey();
        advance(30);
        world.placeBomb({ x: 300, y: 690 });
        advance(50);
        monkey.launch(0, -14);
        expect(monkey.leaping).toBe(true);

        while (world.bombs().length > 0) {
            advance(1);
        }

        // Still in the air, thrown by the blast: not a leap of his any more.
        expect(monkey.grounded).toBe(false);
        expect(monkey.leaping).toBe(false);
    });

    it('is a fall when he was merely dropped from as high', () => {
        const { monkey, advance, events } = withMonkey();
        advance(30);

        put(monkey, { x: 300, y: 300 }, { x: 0, y: -12 });
        advance(240);

        expect(events('monkey.hit')).not.toEqual([]);
    });
});

describe('in the background', () => {
    const away = (specs = [spec(1, 400, 680)]): MonkeyHarness => {
        const harness = withMonkey({ specs });
        harness.monkey.recede({ x: 400, y: 640 }, 0.5);
        return harness;
    };

    it('lets the page rest: his way there is none of the physics', () => {
        const { world, monkey, advance } = away();
        advance(60);

        expect(world.resting).toBe(true);
        expect(monkey.position).toEqual({ x: 400, y: 622.5 });
    });

    it('is taken by the hand, and has his size back there', () => {
        const { world, monkey, advance } = away();

        world.grab(MONKEY, { x: 400, y: 622 });
        expect(monkey.away).toBe(false);
        expect(world.monkeyHeld).toBe(true);
        world.drag({ x: 200, y: 400 });
        advance(60);

        expect(monkey.size).toBe(1);
        expect(monkey.position.x).toBeCloseTo(200, -1);
    });

    it('floats out in front when the gravity goes, not when it comes back', () => {
        const { world, monkey } = away();
        world.setZeroGravity(false);
        expect(monkey.away).toBe(true);

        world.setZeroGravity(true);

        expect(monkey.away).toBe(false);
    });

    it('falls in front of the pieces to the floor, and moves none', () => {
        const harness = away();
        const { world, monkey, advance } = harness;
        loosen(world, 1);
        advance(60);
        const before = positionOf(world, 1);

        monkey.comeForward();
        expect(world.resting).toBe(false);
        advance(60);

        expect(monkey.position.y).toBeCloseTo(665, 0);
        expect(monkey.size).toBe(1);
        expect(positionOf(world, 1).x).toBeCloseTo(before.x, 1);
        expect(positionOf(world, 1).y).toBeCloseTo(before.y, 1);
    });

    it('keeps the loop going until he is his own size', () => {
        const { world, monkey, advance } = withMonkey();
        advance(60);
        expect(world.resting).toBe(true);
        monkey.recede({ x: 300, y: 700 }, 0.2);
        advance(60);
        monkey.comeForward();
        Body.setPosition(monkey.body, { x: 300, y: 665 });

        advance(20);
        expect(monkey.size).toBeLessThan(1);
        expect(world.resting).toBe(false);
        advance(30);
        expect(world.resting).toBe(true);
    });

    it('has nothing in his way to his cigarette', () => {
        const { world, monkey, advance } = withMonkey({
            monkeyAt: 300,
            specs: [spec(1, 370, 680)],
        });
        loosen(world, 1);
        advance(60);
        world.loseCigarette(1, 'hit');
        advance(60);
        const wall = monkey.position;
        expect(world.inHisWay()).toEqual([1]);

        monkey.recede({ x: wall.x, y: 700 }, 1);

        expect(world.inHisWay()).toEqual([]);
    });
});

describe('what he can sit on', () => {
    const upOn = (over: Partial<PieceSpec> = {}): MonkeyHarness => {
        const harness = withMonkey({ specs: [spec(1, 500, 300, over)] });
        put(harness.monkey, { x: 500, y: 244 });
        harness.advance(20);
        return harness;
    };

    it('is the piece he stands on, home and not in anyone’s hand', () => {
        const { world, monkey, advance } = upOn();
        expect(world.seats).toEqual([1, 1]);

        world.grab(MONKEY, monkey.position);
        expect(world.seats).toEqual([]);
        world.release({ x: 0, y: 0 });
        expect(world.seats).toEqual([1, 1]);

        put(monkey, { x: 500, y: 200 });
        advance(1);
        expect(world.seats).toEqual([]);
    });

    it('is drawn lower than he stands when it is a letter without ascender', () => {
        const letter = upOn({ ink: { top: -8, bottom: 20 } });
        expect(letter.world.sinkAt(letter.monkey.soles)).toBeCloseTo(12, 0);
        const link = upOn();
        expect(link.world.sinkAt(link.monkey.soles)).toBeCloseTo(0, 0);
    });

    it('is nothing on the floor, where nothing weighs, nor for a loose piece', () => {
        const low = withMonkey({ specs: [spec(1, 500, 720)] });
        put(low.monkey, { x: 500, y: 665 });
        low.advance(20);
        expect(low.monkey.grounded).toBe(true);
        expect(low.world.seats).toEqual([]);

        const floating = upOn();
        floating.world.setZeroGravity(true);
        expect(floating.world.seats).toEqual([]);

        const loose = withMonkey({ specs: [spec(1, 500, 300)] });
        loosen(loose.world, 1);
        loose.advance(120);
        put(loose.monkey, {
            x: 500,
            y: positionOf(loose.world, 1).y - 20 - 35,
        });
        loose.advance(20);
        expect(loose.world.seats).toEqual([]);
        expect(withMonkey().world.seats).toEqual([]);
    });
});
