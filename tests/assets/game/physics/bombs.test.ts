import { describe, expect, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import type { Placement } from '../../../../assets/game/physics/world';
import {
    cigaretteAt,
    lay,
    loosen,
    place,
    setup,
    spec,
    withCigarette,
    withMonkey,
    type MonkeyHarness,
} from './world_fixture';

describe('bombs', () => {
    it('places a bomb, within the floor', () => {
        const { world, events } = setup();

        expect(world.placeBomb({ x: 400, y: 200 })).toBe(1);
        expect(world.placeBomb({ x: 300, y: 900 })).toBe(2);

        expect(events('bomb.placed')).toEqual([
            { id: 1, at: { x: 400, y: 200 } },
            { id: 2, at: { x: 300, y: 680 } },
        ]);
    });

    it('holds at most 5 bombs at a time', () => {
        const { world, events, tickClock } = setup();
        for (let i = 0; i < 5; i++) {
            expect(world.placeBomb({ x: 100 * (i + 1), y: 100 })).toBe(i + 1);
        }

        expect(world.placeBomb({ x: 700, y: 100 })).toBeUndefined();
        expect(events('bomb.placed')).toHaveLength(5);

        tickClock(1500);
        expect(world.placeBomb({ x: 700, y: 100 })).toBe(6);
    });

    it('blows up after 1.5 s of game time, not before', () => {
        const { world, events, tickClock } = setup({ specs: [] });
        world.placeBomb({ x: 400, y: 200 });

        tickClock(1499);
        expect(events('bomb.exploded')).toEqual([]);
        tickClock(1);

        expect(events('bomb.exploded')).toEqual([
            { id: 1, at: { x: 400, y: 200 }, radius: 300, freed: [] },
        ]);
    });

    it('falls to the floor while the fuse burns', () => {
        const { world, advance, events } = setup();
        world.placeBomb({ x: 400, y: 300 });

        advance(89);
        expect(events('bomb.exploded')).toEqual([]);
        advance(2);

        const [exploded] = events('bomb.exploded');
        expect(exploded?.at.y).toBeGreaterThan(660);
    });

    it('bounces on the floor while the fuse burns', () => {
        const { world, advance, tickClock, events } = setup({ specs: [] });
        world.placeBomb({ x: 400, y: 300 });

        advance(80);
        tickClock(250);

        const [exploded] = events('bomb.exploded');
        // At rest on the floor it would sit at 685.
        expect(exploded?.at.y).toBeLessThan(675);
    });

    it('only bumps a pinned piece it lands on', () => {
        const { world, advance, events } = setup({
            specs: [spec(1, 500, 650)],
        });
        world.placeBomb({ x: 500, y: 300 });

        advance(70);

        expect(events('item.freed')).toEqual([]);
        expect(events('item.bumped')[0]?.id).toBe(1);
    });

    it('is gone once it blew: nothing rests on it', () => {
        const { world, advance, tickClock } = setup();
        world.placeBomb({ x: 500, y: 650 });
        tickClock(1500);
        loosen(world, 1);

        advance(250);

        // On the floor, not on the bomb that was there.
        expect(300 + place(world, 1).dy).toBeCloseTo(680, 0);
    });

    it('frees and throws the pieces in reach, away from the blast', () => {
        const { world, events, tickClock, advance } = setup({
            specs: [spec(1, 500, 600), spec(2, 800, 650), spec(3, 801, 650)],
        });
        world.placeBomb({ x: 500, y: 650 });

        tickClock(1500);
        advance(1);

        // Piece 2 is exactly 300 px away: in reach with the weakest push. Piece 3 is out.
        expect(events('bomb.exploded')).toMatchObject([
            { id: 1, radius: 300, freed: [1, 2] },
        ]);
        expect(events('item.freed')).toEqual([
            { id: 1, kind: 'block', by: 'bomb' },
            { id: 2, kind: 'block', by: 'bomb' },
        ]);
        // Piece 1 is straight above the blast: pushed up hard.
        expect(place(world, 1).dy).toBeLessThan(-20);
        expect(Math.abs(place(world, 1).dx)).toBeLessThan(5);
        // Piece 2 is level with it on the right: pushed right.
        expect(place(world, 2).dx).toBeGreaterThan(5);
        expect(world.placements().map((p) => p.id)).toEqual([1, 2]);
    });

    it('pushes harder the nearer the piece is', () => {
        const { world, tickClock, advance } = setup({
            specs: [spec(1, 600, 650), spec(2, 780, 650)],
        });
        world.placeBomb({ x: 500, y: 650 });

        tickClock(1500);
        advance(1);

        expect(place(world, 1).dx).toBeGreaterThan(place(world, 2).dx);
    });

    it('pushes a piece that is already loose, without reporting it as freed', () => {
        const { world, tickClock, advance, events } = setup({
            specs: [spec(1, 600, 650)],
        });
        loosen(world, 1);
        world.placeBomb({ x: 500, y: 650 });

        tickClock(1500);
        advance(1);

        expect(events('bomb.exploded')).toMatchObject([{ freed: [] }]);
        expect(place(world, 1).dx).toBeGreaterThan(5);
    });

    it('throws a piece from where it was blown, even carried off as it comes loose', () => {
        // How far the first step after the blast takes it.
        const thrown = (carriedTo?: Point): Placement => {
            const { world, bus, tickClock, advance } = setup({
                specs: [spec(1, 600, 600)],
                random: () => 1,
            });
            bus.on('item.freed', ({ id }) => {
                if (carriedTo) {
                    lay(world, id, carriedTo);
                }
            });
            world.placeBomb({ x: 500, y: 650 });
            tickClock(1500);
            const from = place(world, 1);
            advance(1);
            const to = place(world, 1);
            return { ...to, dx: to.dx - from.dx, dy: to.dy - from.dy };
        };
        const stayed = thrown();

        // On the other side of the blast, and out of its reach.
        const carried = thrown({ x: 100, y: 300 });

        expect(stayed.dx).toBeGreaterThan(5);
        expect(carried.dx).toBeCloseTo(stayed.dx);
        expect(carried.dy).toBeCloseTo(stayed.dy);
        expect(carried.angle).toBeCloseTo(stayed.angle);
    });

    it('scales the radius with the page width', () => {
        const { world, events, tickClock } = setup({
            specs: [],
            bounds: { width: 400, floor: 700 },
        });
        world.placeBomb({ x: 200, y: 200 });

        tickClock(1500);

        expect(events('bomb.exploded')).toMatchObject([{ radius: 220 }]);
    });

    it('kicks a bomb beside it away', () => {
        const { world, events, tickClock, advance } = setup({ specs: [] });
        world.placeBomb({ x: 500, y: 300 });
        tickClock(500);
        world.placeBomb({ x: 500, y: 250 });

        tickClock(1000);
        advance(5);
        tickClock(500);

        const exploded = events('bomb.exploded');
        expect(exploded.map((e) => e.id)).toEqual([1, 2]);
        // Bomb 2 was straight above bomb 1: pushed up, by half what a piece there would get.
        expect(exploded[1]?.at.y).toBeLessThan(200);
        expect(exploded[1]?.at.y).toBeGreaterThan(130);
    });

    it('does not kick a bomb that sits on the blast, or out of its reach', () => {
        const { world, events, tickClock, advance } = setup({ specs: [] });
        world.placeBomb({ x: 500, y: 300 });
        tickClock(500);
        world.placeBomb({ x: 500, y: 300 });
        world.placeBomb({ x: 900, y: 300 });

        tickClock(1000);
        advance(5);
        tickClock(450);

        const exploded = events('bomb.exploded');
        expect(exploded).toHaveLength(3);
        // They only fell, a few pixels in 5 steps: no push up, none to the side.
        expect(exploded[1]?.at.x).toBeCloseTo(500, 0);
        expect(exploded[1]?.at.y).toBeGreaterThan(300);
        expect(exploded[1]?.at.y).toBeLessThan(310);
        expect(exploded[2]?.at.x).toBeCloseTo(900, 0);
        expect(exploded[2]?.at.y).toBeLessThan(310);
    });

    it('does not kick a bomb 1 px from the blast either', () => {
        const { world, events, tickClock, advance } = setup({ specs: [] });
        world.placeBomb({ x: 500, y: 300 });
        tickClock(500);
        world.placeBomb({ x: 501, y: 300 });

        tickClock(1000);
        advance(5);
        tickClock(450);

        const exploded = events('bomb.exploded');
        expect(exploded[1]?.at.x).toBeCloseTo(501, 0);
    });
});

// What the world shows of its bombs and its tornado, for the effects layer to draw.
describe('what the effects layer sees of them', () => {
    it('lists each pending bomb with its place, turn and how far its fuse has burnt', () => {
        const { world, tickClock } = setup({ specs: [] });
        world.placeBomb({ x: 400, y: 200 });
        tickClock(750);
        world.placeBomb({ x: 300, y: 100 });

        const [first, second] = world.bombs();

        expect(world.bombs()).toHaveLength(2);
        expect(first).toMatchObject({ id: 1, x: 400, y: 200, angle: 0 });
        expect(first?.fuse).toBeCloseTo(0.5);
        expect(second).toMatchObject({ id: 2, x: 300, y: 100, fuse: 0 });
    });

    it('follows the body as it falls', () => {
        const { world, advance } = setup({ specs: [] });
        world.placeBomb({ x: 400, y: 200 });

        advance(40);

        const [bomb] = world.bombs();
        expect(bomb?.y).toBeGreaterThan(300);
        expect(bomb?.x).toBeCloseTo(400, 0);
    });

    it('reads the turn of the body', () => {
        const { world, advance } = setup({ specs: [] });
        world.placeBomb({ x: 400, y: 200 });
        world.startTornado(300);

        advance(30);

        expect(Math.abs(world.bombs()[0]?.angle ?? 0)).toBeGreaterThan(0);
    });

    it('drops a bomb once it has blown or been cancelled', () => {
        const { world, tickClock } = setup({ specs: [] });
        world.placeBomb({ x: 400, y: 200 });
        tickClock(1500);
        world.placeBomb({ x: 300, y: 100 });

        expect(world.bombs().map((bomb) => bomb.id)).toEqual([2]);

        world.dispose();
        expect(world.bombs()).toEqual([]);
    });
});

describe('a bomb going off near the monkey', () => {
    const blast = (bombX: number): MonkeyHarness => {
        const world = withMonkey();
        world.world.placeBomb({ x: bombX, y: 680 });
        // The fuse is 1.5 s of game time.
        world.advance(91);
        return world;
    };

    it('throws him away from it, harder the nearer it is', () => {
        const { monkey, events } = blast(400);

        expect(events('bomb.exploded')).toHaveLength(1);
        expect(monkey.body.velocity.x).toBeLessThan(-18);
        expect(monkey.body.velocity.y).toBeLessThan(0);
    });

    it('says the blast caught him, after the explosion, with the bomb’s id', () => {
        const world = withMonkey();
        const id = world.world.placeBomb({ x: 400, y: 680 });

        world.advance(91);

        expect(world.events('monkey.blasted')).toEqual([{ bomb: id }]);
        expect(
            world.log
                .map(({ name }) => name)
                .filter(
                    (name) =>
                        name.startsWith('monkey.b') || name === 'bomb.exploded',
                ),
        ).toEqual(['bomb.exploded', 'monkey.blasted']);
    });

    it('does nothing to him in the background, however near it looks', () => {
        const { world, monkey, events, advance } = withMonkey();
        monkey.recede({ x: 400, y: 660 }, 0.5);
        world.placeBomb({ x: 400, y: 680 });

        advance(91);

        expect(events('bomb.exploded')).toHaveLength(1);
        expect(events('monkey.blasted')).toEqual([]);
        expect(monkey.away).toBe(true);
        expect(monkey.position).toEqual({ x: 400, y: 642.5 });
    });

    it('says it at the edge of his reach, a bit past a piece’s', () => {
        expect(blast(630).events('monkey.blasted')).toHaveLength(1);
    });

    it('throws him by at least a weak blast’s share: never gently, within reach', () => {
        const { monkey } = blast(630);

        expect(monkey.body.velocity.x).toBeLessThan(-15);
        expect(monkey.body.velocity.x).toBeGreaterThan(-19);
    });

    it('leaves him alone beyond a bit more than the blast’s radius', () => {
        const { monkey, events } = blast(646);

        expect(events('bomb.exploded')).toHaveLength(1);
        expect(Math.abs(monkey.body.velocity.x)).toBeLessThan(0.5);
    });

    it('does not say it when the blast is out of his reach', () => {
        expect(blast(646).events('monkey.blasted')).toEqual([]);
    });
});

describe('a bomb going off near the cigarette', () => {
    it('kicks the cigarette on the floor, on 0.4 of the falloff a piece gets', () => {
        const { world, advance, clock } = withCigarette();
        const before = cigaretteAt(world).x;
        // Bombs hit from 133 px to its right: strength 1 - 133 / 300.
        world.placeBomb({ x: before + 133, y: 690 });
        while (world.bombs().length > 0) {
            advance(1);
        }
        const exploded = cigaretteAt(world).x;
        advance(1);

        const moved = cigaretteAt(world).x - exploded;
        // Power 7 + 24 * 0.4 * (1 - d / r), to the left, a little less for the air.
        expect(moved).toBeLessThan(-8);
        expect(moved).toBeGreaterThan(-14);
        expect(clock.now()).toBeGreaterThan(0);
    });

    it('does not reach it when it lies further than its radius', () => {
        const { world, advance } = withCigarette();
        const before = cigaretteAt(world).x;

        world.placeBomb({ x: before + 400, y: 690 });
        advance(120);

        expect(world.cigarette()?.x).toBeCloseTo(before, 0);
    });
});
