import { Body, Composite, Engine, Events } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { Contacts } from '../../../../assets/game/physics/contacts';
import { traitsOf } from '../../../../assets/game/physics/kinds';
import { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import { Pieces } from '../../../../assets/game/physics/pieces';
import {
    MONKEY,
    type PhysicsWorld,
} from '../../../../assets/game/physics/world';
import {
    loosen,
    openPage,
    positionOf,
    put,
    setup,
    spec,
    withMonkey,
    type Harness,
    type MonkeyHarness,
} from './world_fixture';

// What the engine reports of the bodies that touch: hits, pieces struck loose, what holds the monkey up.
describe('impacts', () => {
    const stack = (gap: number): Harness =>
        setup({
            specs: [spec(1, 500, 660 - 40 - gap), spec(2, 500, 660)],
        });

    it('frees a pinned piece a fast one lands on, and reports both hits', () => {
        const { world, advance, events } = stack(60);
        loosen(world, 1, { x: 0, y: 18 });

        advance(30);

        expect(events('item.freed')).toEqual([
            { id: 1, kind: 'block', by: 'grab' },
            { id: 2, kind: 'block', by: 'impact' },
        ]);
        const hits = events('item.hit');
        const ids = hits.filter((h) => h.against === 'piece').map((h) => h.id);
        expect(ids.sort()).toEqual([1, 2]);
        expect(hits[0]?.kind).toBe('block');
        expect(hits[0]?.speed).toBeGreaterThanOrEqual(7);
        expect(world.placements().map((p) => p.id)).toEqual([1, 2]);
    });

    it('frees it once: put back, it stays until something strikes it again', () => {
        const { world, advance, events } = stack(60);
        loosen(world, 1, { x: 0, y: 18 });
        advance(30);
        expect(events('item.freed').map(({ id }) => id)).toEqual([1, 2]);

        world.restore(1);
        world.restore(2);
        advance(30);

        expect(world.allHome()).toBe(true);
        expect(events('item.freed')).toHaveLength(2);
    });

    it('leaves a pinned piece alone when one rests on it gently', () => {
        const { world, advance, events } = stack(2);
        loosen(world, 1);

        advance(30);

        expect(events('item.freed')).toHaveLength(1);
        expect(events('item.hit')).toEqual([]);
        expect(world.placements().map((p) => p.id)).toEqual([1]);
    });

    it('reports a hard hit on the floor', () => {
        const { world, advance, events } = setup({
            specs: [spec(1, 500, 600)],
        });
        loosen(world, 1, { x: 0, y: 14 });

        advance(20);

        const hits = events('item.hit');
        expect(hits).toHaveLength(1);
        expect(hits[0]).toMatchObject({ id: 1, against: 'floor' });
    });

    it('reports a hard hit on a wall', () => {
        const { world, advance, events } = setup();
        loosen(world, 1, { x: -25, y: 0 });

        advance(30);

        const hits = events('item.hit');
        expect(hits[0]?.against).toBe('wall');
    });

    it('reports a hard hit on a bomb', () => {
        const { world, advance, events } = setup();
        world.placeBomb({ x: 500, y: 650 });
        loosen(world, 1, { x: 0, y: 15 });

        advance(30);

        const hits = events('item.hit');
        expect(hits.some((h) => h.id === 1 && h.against === 'bomb')).toBe(true);
    });
});

describe('the monkey falling and being hit', () => {
    const drop = (from: number): MonkeyHarness => {
        const world = withMonkey();
        Body.setPosition(world.monkey.body, { x: 300, y: from });
        world.advance(160);
        return world;
    };

    it('lands softly from a short fall: a landing, no hit', () => {
        const { events } = drop(600);

        const landed = events('monkey.landed');
        expect(landed).toHaveLength(1);
        expect(landed[0]?.speed).toBeGreaterThan(2);
        expect(landed[0]?.speed).toBeLessThan(10);
        expect(events('monkey.hit')).toEqual([]);
    });

    it('is hit by the floor after a hard fall', () => {
        const { events } = drop(100);

        const hits = events('monkey.hit');
        expect(hits.length).toBeGreaterThan(0);
        expect(hits[0]?.against).toBe('floor');
        expect(hits[0]?.speed).toBeGreaterThanOrEqual(10);
        expect(events('monkey.landed')).toHaveLength(1);
    });

    it('stands on the floor, but the side walls let him through', () => {
        const { monkey, advance } = withMonkey({ monkeyAt: 600 });
        put(monkey, { x: 995, y: 665 }, { x: 6, y: 0 });

        advance(30);

        expect(monkey.position.x).toBeGreaterThan(1010);
        expect(monkey.position.y).toBeCloseTo(665, 0);
    });

    it('goes through the ceiling when thrown up, with no hit on the way', () => {
        const { world, monkey, advance, events } = withMonkey();
        world.grab(MONKEY, { x: 300, y: 665 });
        world.release({ x: 0, y: -26 });

        advance(60);

        // The ceiling would have stopped his centre 35 px below the top.
        expect(monkey.position.y).toBeLessThan(0);
        expect(events('monkey.hit')).toEqual([]);
    });

    it('is hit by a piece thrown at him at 7 px per step or more, and by the floor only from 10', () => {
        const piece = withMonkey({ specs: [spec(1, 400, 665)] });
        loosen(piece.world, 1, { x: -8, y: 0 });
        piece.advance(30);
        const hits = piece.events('monkey.hit');
        expect(hits[0]?.against).toBe('piece');
        expect(hits[0]?.speed).toBeGreaterThanOrEqual(7);
        expect(hits[0]?.speed).toBeLessThan(10);

        // 145 px above his feet, he lands at about 9 px per step.
        const floor = drop(520);
        expect(floor.events('monkey.landed')).toHaveLength(1);
        expect(floor.events('monkey.hit')).toEqual([]);
    });

    it('is hit by a piece thrown at him, which is hit by him', () => {
        const { world, events, advance } = withMonkey({
            specs: [spec(1, 700, 665)],
        });
        loosen(world, 1, { x: -30, y: 0 });

        advance(30);

        const hits = events('monkey.hit');
        expect(hits[0]?.against).toBe('piece');
        expect(hits[0]?.speed).toBeGreaterThan(20);
        const items = events('item.hit');
        expect(items).toContainEqual(
            expect.objectContaining({ id: 1, against: 'monkey' }),
        );
    });

    it('is not hit by a piece rolling gently against him', () => {
        const { world, events, advance } = withMonkey({
            specs: [spec(1, 700, 665)],
        });
        loosen(world, 1, { x: -5, y: 0 });

        advance(40);

        expect(events('monkey.hit')).toEqual([]);
    });

    it('is not hit by what he walks into at his own pace', () => {
        const { monkey, events, advance } = withMonkey({
            specs: [spec(1, 500, 600, { width: 40, height: 200 })],
        });
        monkey.goTo(900, 3);

        advance(120);

        expect(events('monkey.hit')).toEqual([]);
    });
});

describe('the monkey standing on the page', () => {
    it('does not free a pinned piece he steps onto or settles on', () => {
        const { monkey, events, advance } = withMonkey({
            // Its top is at 480; he lands on it from 30 px above.
            specs: [spec(1, 300, 500)],
        });
        Body.setPosition(monkey.body, { x: 300, y: 480 - 35 - 30 });

        advance(120);

        expect(events('item.freed')).toEqual([]);
        expect(monkey.position.y).toBeCloseTo(480 - 35, 0);
        expect(monkey.grounded).toBe(true);
    });

    it('frees a pinned piece struck by another, and only bumps it under a violent shock', () => {
        const throwAt = (speed: number): MonkeyHarness => {
            const harness = withMonkey({
                specs: [spec(1, 600, 300), spec(2, 480, 300)],
            });
            loosen(harness.world, 2, { x: speed, y: 0 });
            harness.advance(10);
            return harness;
        };

        const violent = throwAt(20);
        expect(violent.events('item.freed')).toContainEqual({
            id: 1,
            kind: 'block',
            by: 'impact',
        });
        expect(violent.events('item.bumped')).toEqual([]);

        const gentle = throwAt(15);
        expect(gentle.world.piece(1)?.pinned).toBe(true);
        const [bump, ...others] = gentle.events('item.bumped');
        expect(others).toEqual([]);
        expect(bump).toMatchObject({ id: 1, kind: 'block' });
        // As fast as it came, before the contact stopped it.
        expect(bump?.velocity.x).toBeGreaterThan(14);
        expect(bump?.velocity.y).toBeGreaterThan(0);
    });

    it('says nothing of what is too soft to be felt', () => {
        const { world, events, advance } = withMonkey({
            specs: [spec(1, 600, 300), spec(2, 495, 300)],
        });
        loosen(world, 2, { x: 3.5, y: 0 });

        advance(3);

        expect(events('item.bumped')).toEqual([]);
        expect(world.piece(1)?.pinned).toBe(true);
    });

    it('is stopped by a pinned piece in his way, hops it three times, and gives up', () => {
        const { world, monkey, events, advance } = withMonkey({
            // A wall from the floor to far above his highest hop.
            specs: [spec(1, 500, 300, { width: 40, height: 800 })],
        });
        monkey.goTo(800, 3);

        for (let step = 0; step < 900 && !monkey.blocked; step++) {
            advance(1);
        }

        expect(monkey.blocked).toBe(true);
        expect(monkey.position.x).toBeLessThan(500);
        expect(events('item.freed')).toEqual([]);
        expect(world.piece(1)?.pinned).toBe(true);
    });

    // Whether he ever stood 40 px over the floor, and whether he ever went in front of the page.
    const walkOver = (
        { monkey, advance }: MonkeyHarness,
        steps: number,
    ): { stood: boolean; aloft: boolean } => {
        const seen = { stood: false, aloft: false };
        monkey.goTo(700, 3);
        for (let step = 0; step < steps; step++) {
            advance(1);
            seen.stood ||=
                monkey.grounded && Math.abs(monkey.position.y - 625) < 2;
            seen.aloft ||= monkey.aloft;
        }
        return seen;
    };

    it('hops onto a low obstacle, off it, and goes on', () => {
        const harness = withMonkey({
            specs: [spec(1, 500, 680, { width: 100, height: 40 })],
        });

        expect(walkOver(harness, 400)).toEqual({ stood: true, aloft: false });
        expect(harness.monkey.position.x).toBeGreaterThan(680);
        expect(harness.monkey.destination).toBeUndefined();
    });

    it('hops onto a loose piece that something holds, and stands on it', () => {
        const harness = withMonkey({
            specs: [
                spec(1, 480, 680),
                spec(2, 550, 680, { width: 40, height: 40 }),
            ],
        });
        loosen(harness.world, 1);

        expect(walkOver(harness, 400)).toEqual({ stood: true, aloft: false });
        expect(harness.monkey.destination).toBeUndefined();
    });

    it('is blocked on the floor by what is too high for him, and stays behind it', () => {
        const harness = withMonkey({
            specs: [spec(1, 500, 550, { width: 40, height: 300 })],
        });

        expect(walkOver(harness, 400).aloft).toBe(false);
        expect(harness.monkey.blocked).toBe(true);
        expect(harness.monkey.position.x).toBeLessThan(480);
    });
});

describe('the monkey in the air', () => {
    it('is no landing at the top of a throw straight up: only back down', () => {
        const { monkey, advance, events } = withMonkey();
        Body.setVelocity(monkey.body, { x: 0, y: -12 });

        for (let step = 0; step < 200; step++) {
            advance(1);
            if (monkey.position.y < 640) {
                expect(events('monkey.landed'), String(step)).toEqual([]);
                expect(monkey.grounded, String(step)).toBe(false);
            }
        }

        expect(events('monkey.landed')).toHaveLength(1);
        expect(monkey.grounded).toBe(true);
    });

    it('is not held up by what rests nearby, nor by what he bumps his head on', () => {
        const rest = withMonkey({ specs: [spec(1, 500, 680)] });
        loosen(rest.world, 1);
        rest.advance(60);
        Body.setVelocity(rest.monkey.body, { x: 0, y: -12 });
        for (let step = 0; step < 70; step++) {
            rest.advance(1);
            // Up to the top of the throw and past it, with the piece resting on the floor.
            if (rest.monkey.position.y < 630) {
                expect(rest.monkey.grounded, String(step)).toBe(false);
            }
        }

        const first = withMonkey();
        Body.setPosition(first.monkey.body, { x: 300, y: 300 });
        first.advance(1);
        expect(first.monkey.grounded).toBe(false);

        // A piece 50 px above his head: he hits it with his head, going up.
        const bump = withMonkey({ specs: [spec(1, 300, 560)] });
        Body.setVelocity(bump.monkey.body, { x: 0, y: -4 });
        for (let step = 0; step < 30; step++) {
            bump.advance(1);
            if (bump.monkey.position.y < 640) {
                expect(bump.monkey.grounded, String(step)).toBe(false);
            }
        }
    });

    it('is held up by a bomb under him, which the engine names after him', () => {
        const { world, monkey, advance } = withMonkey({
            specs: [spec(1, 300, 680)],
        });
        // The bomb rests on a piece lying on the floor: its top is 70 px above the floor, so
        // only the contact holds him.
        loosen(world, 1);
        Body.setPosition(monkey.body, { x: 700, y: 665 });
        world.placeBomb({ x: 300, y: 600 });
        advance(30);
        put(monkey, { x: 300, y: 540 });
        let held = false;

        for (let step = 0; step < 40; step++) {
            advance(1);
            held ||= monkey.grounded && monkey.position.y < 640;
        }

        expect(held).toBe(true);
    });

    it('is held up by a piece under him, which is what stands him on it', () => {
        const { monkey, advance } = withMonkey({ specs: [spec(1, 300, 500)] });
        Body.setPosition(monkey.body, { x: 300, y: 480 - 35 - 30 });

        advance(120);

        expect(monkey.grounded).toBe(true);
        expect(monkey.position.y).toBeLessThan(500);
    });

    it('is not held up by a piece he only leans on from the side', () => {
        const { monkey, advance } = withMonkey({
            specs: [spec(1, 330, 400, { width: 20, height: 800 })],
        });
        put(monkey, { x: 295, y: 300 }, { x: 3, y: 0 });

        advance(2);

        expect(monkey.grounded).toBe(false);
    });

    it('is hurt by a hard fall onto a pinned piece, like onto the floor, and not by a lesser one', () => {
        const soft = withMonkey({ specs: [spec(1, 300, 500)] });
        Body.setPosition(soft.monkey.body, { x: 300, y: 480 - 35 - 145 });
        soft.advance(120);
        expect(soft.events('monkey.hit')).toEqual([]);

        const hard = withMonkey({ specs: [spec(1, 300, 500)] });
        Body.setPosition(hard.monkey.body, { x: 300, y: 480 - 35 - 260 });
        hard.advance(60);
        expect(hard.events('monkey.hit')).toContainEqual(
            expect.objectContaining({ against: 'piece' }),
        );
    });
});

describe('the moves of the monkey against a pinned piece', () => {
    // A block 500 px over the floor, so that the whole page is under him when he falls.
    const board = [spec(1, 300, 560, { width: 300, height: 100 })];
    const broken = ({ world }: MonkeyHarness): boolean =>
        world.piece(1)?.pinned === false;

    it('bumps it by his highest jump, his head right under it', () => {
        const harness = withMonkey({ specs: board });
        harness.advance(5);

        harness.monkey.launch(0, -14);
        harness.advance(60);

        expect(broken(harness)).toBe(false);
        expect(harness.events('item.bumped')[0]?.velocity.y).toBeLessThan(-13);
    });

    it('bumps it by a fall from the top of the page', () => {
        const harness = withMonkey({
            specs: [spec(1, 300, 680, { width: 300 })],
        });
        Body.setPosition(harness.monkey.body, { x: 300, y: -35 });

        harness.advance(120);

        expect(broken(harness)).toBe(false);
        expect(harness.events('item.bumped')[0]?.velocity.y).toBeGreaterThan(
            13,
        );
    });

    it('breaks it when he is thrown at it, and it leaves with its share of his speed', () => {
        const harness = withMonkey({ specs: [spec(1, 700, 300)] });
        put(harness.monkey, { x: 500, y: 300 }, { x: 26, y: 0 });

        while (!broken(harness)) {
            harness.advance(1);
        }

        // He weighs about 5.4 and the block 10: a third of his 25 px per step.
        const { x } = positionOf(harness.world, 1);
        expect(x - 700).toBeGreaterThan(7);
        expect(x - 700).toBeLessThan(11);
        expect(harness.events('item.freed')).toHaveLength(1);
    });

    it('leaves alone one that a listener has taken in the meantime', () => {
        const { world, monkey, bus, events, advance } = withMonkey({
            specs: [spec(1, 700, 300)],
        });
        bus.on('monkey.hit', () => {
            world.grab(1, { x: 700, y: 300 });
        });
        put(monkey, { x: 500, y: 300 }, { x: 26, y: 0 });

        while (!world.pieceHeld) {
            advance(1);
        }
        advance(1);

        expect(events('item.freed')).toEqual([
            { id: 1, kind: 'block', by: 'grab' },
        ]);
        expect(Math.abs(positionOf(world, 1).x - 700)).toBeLessThan(3);
    });
});

describe('a striker that is stopped before the piece it struck leaves', () => {
    it.each([
        [
            'sent home',
            (world: PhysicsWorld): void => {
                world.send(2, 'arc');
            },
        ],
        [
            'put back',
            (world: PhysicsWorld): void => {
                world.restore(2);
            },
        ],
    ])('breaks it all the same: %s', (_how, stop) => {
        const { world, events, advance } = setup({
            specs: [spec(1, 600, 300), spec(2, 480, 300)],
        });
        loosen(world, 2, { x: 25, y: 0 });
        while (events('item.hit').length === 0) {
            advance(1);
        }
        stop(world);
        advance(2);

        expect(events('item.freed').map(({ id }) => id)).toEqual([2, 1]);
        // Two blocks of the same weight: half of its 25.
        const { x } = positionOf(world, 1);
        expect(x - 600).toBeGreaterThan(15);
        expect(x - 600).toBeLessThan(26);
    });
});

describe('going in front of the page', () => {
    // A block across his way up, `gap` px over his head.
    const flight = (gap: number, weight?: 'light'): MonkeyHarness => {
        const harness = withMonkey({
            bounds: { width: 1000, floor: 1000 },
            specs: [
                spec(1, 300, 930 - gap - 20, {
                    traits: traitsOf('block', { weight }),
                }),
            ],
        });
        harness.monkey.fly({ x: 300, y: 40 });
        return harness;
    };
    const climb = (harness: MonkeyHarness, to: number): number => {
        let steps = 0;
        while (harness.monkey.position.y > to && steps < 300) {
            harness.advance(1);
            steps++;
        }
        return steps;
    };

    it('bumps in flight what he strikes at low speed, and goes on as if nothing were there', () => {
        const harness = flight(30);
        const free = flight(3000);

        expect(climb(harness, 700)).toBe(climb(free, 700));

        expect(harness.world.piece(1)?.pinned).toBe(true);
        expect(harness.events('item.bumped')).toHaveLength(1);
        expect(harness.monkey.grounded).toBe(false);
    });

    it('breaks it at full speed, loses the share it takes, and still gets there', () => {
        const harness = flight(400);
        while (harness.world.piece(1)?.pinned === true) {
            harness.advance(1);
        }

        expect(harness.monkey.body.speed).toBeLessThan(10);
        expect(climb(harness, 45)).toBeLessThan(60);
        // It went up with the shock, then falls: he is through it.
        expect(harness.events('item.freed')).toEqual([
            { id: 1, kind: 'block', by: 'impact' },
        ]);
    });

    it('keeps his speed when another breaks a piece meanwhile', () => {
        const speedAfter = (thrown: number): number => {
            const { world, monkey, events, advance } = withMonkey({
                specs: [spec(1, 700, 300), spec(2, 850, 300)],
            });
            loosen(world, 1, { x: thrown, y: 0 });
            monkey.fly({ x: 300, y: 40 });
            advance(10);
            expect(events('item.freed')).toHaveLength(thrown > 0 ? 2 : 1);
            return monkey.body.speed;
        };

        expect(speedAfter(30)).toBeCloseTo(speedAfter(0));
    });

    it('goes through what he touched as he took off, a step late', () => {
        const { monkey, advance } = withMonkey({
            specs: [spec(1, 300, 500)],
        });
        put(monkey, { x: 300, y: 480 - 35 - 10 });
        advance(60);
        expect(monkey.grounded).toBe(true);

        monkey.fly({ x: 300, y: 660 });
        advance(60);

        expect(monkey.position.y).toBeCloseTo(660, 0);
    });

    it('ends with it: he drops past the one he is in front of, and stands on the next', () => {
        const { monkey, advance } = withMonkey({
            specs: [spec(1, 300, 300), spec(2, 300, 500)],
        });
        put(monkey, { x: 300, y: 400 });
        monkey.fly({ x: 300, y: 300 });
        advance(20);
        expect(monkey.position.y).toBeCloseTo(300, 0);
        expect(monkey.grounded).toBe(false);

        monkey.halt();
        monkey.passThrough(false);
        advance(120);

        expect(monkey.position.y).toBeCloseTo(480 - 35, 0);
        put(monkey, { x: 300, y: 240 });
        advance(60);
        expect(monkey.position.y).toBeCloseTo(280 - 35, 0);
    });

    // The engine names the older body of a pair first: the pinned one, unless told otherwise.
    const drag = (speed: number, heldFirst = false): Harness => {
        const specs = [spec(1, 500, 300), spec(2, 300, 300)];
        const harness = setup({
            specs: heldFirst ? specs.toReversed() : specs,
        });
        const { world, advance } = harness;
        world.grab(2, { x: 300, y: 300 });
        for (let x = 300; x < 500; x += speed) {
            world.drag({ x, y: 300 });
            advance(1);
        }
        return harness;
    };

    it.each([false, true])(
        'drags a held piece over a pinned one without a hitch (made first: %s)',
        (heldFirst) => {
            const { world, events } = drag(10, heldFirst);

            // The spring lags by half a step of the hand.
            expect(positionOf(world, 2).x).toBeGreaterThan(480);
            expect(world.piece(1)?.pinned).toBe(true);
            expect(events('item.bumped')).toHaveLength(1);
        },
    );

    it('breaks it when the hand is fast', () => {
        const { world } = drag(30);

        expect(world.piece(1)?.pinned).toBe(false);
    });

    // Three blocks in a row, his height.
    const row = (): MonkeyHarness =>
        withMonkey({
            bounds: { width: 1000, floor: 1000 },
            specs: [spec(1, 400, 300), spec(2, 520, 300), spec(3, 640, 300)],
        });

    it('does not hurt him, in the hand, unless he breaks something', () => {
        const dragged = (speed: number): MonkeyHarness => {
            const harness = row();
            const { world, monkey, advance } = harness;
            put(monkey, { x: 200, y: 300 });
            world.grab(MONKEY, { x: 200, y: 300 });
            for (let x = 200; x < 800; x += speed) {
                world.drag({ x, y: 300 });
                advance(1);
            }
            return harness;
        };

        const gentle = dragged(13);
        expect(gentle.events('item.bumped')).toHaveLength(3);
        expect(gentle.events('monkey.hit')).toEqual([]);

        const violent = dragged(25);
        expect(violent.events('item.freed').length).toBeGreaterThan(0);
        expect(violent.events('monkey.hit').length).toBeGreaterThan(0);
    });

    it('is solid to him again when a blast throws him out of his flight, but for what he is in front of', () => {
        const { monkey, events, advance } = row();
        put(monkey, { x: 200, y: 300 });
        monkey.fly({ x: 400, y: 300 });
        advance(22);
        monkey.struck();
        monkey.passThrough(false);
        put(monkey, { x: 400, y: 300 }, { x: 15, y: -2 });
        advance(2);
        expect(monkey.position.x).toBeGreaterThan(425);
        expect(events('monkey.hit')).toEqual([]);

        advance(30);
        // The next one is 450 px from the left.
        expect(monkey.position.x).toBeLessThan(450);
        expect(events('monkey.hit').length).toBeGreaterThan(0);
    });

    it('is not stood on what is under him, in front of it', () => {
        const { monkey, advance } = withMonkey({
            bounds: { width: 1000, floor: 1000 },
            specs: [spec(1, 300, 330)],
        });
        put(monkey, { x: 300, y: 278 });
        monkey.fly({ x: 300, y: 900 });
        advance(1);
        monkey.halt();
        for (let step = 0; step < 8; step++) {
            advance(1);
            expect(monkey.grounded, String(step)).toBe(false);
        }
    });

    it('lets a piece put down over a pinned one fall in front of it, until they part', () => {
        const { world, advance } = drag(10);

        world.release({ x: 0, y: 0 });
        advance(120);

        expect(positionOf(world, 2).y).toBeCloseTo(680, 0);
        expect(world.piece(1)?.pinned).toBe(true);
    });

    it('is only for what is held: another piece is stopped, and a loose one is pushed', () => {
        const stopped = setup({
            specs: [spec(1, 500, 660), spec(2, 500, 500), spec(3, 100, 300)],
        });
        loosen(stopped.world, 2);
        stopped.world.grab(3, { x: 100, y: 300 });
        stopped.advance(120);
        expect(positionOf(stopped.world, 2).y).toBeCloseTo(620, 0);

        const pushed = setup({ specs: [spec(1, 500, 680), spec(2, 300, 680)] });
        loosen(pushed.world, 1);
        pushed.advance(30);
        pushed.world.grab(2, { x: 300, y: 680 });
        for (let x = 300; x <= 500; x += 5) {
            pushed.world.drag({ x, y: 680 });
            pushed.advance(1);
        }
        expect(positionOf(pushed.world, 1).x).toBeGreaterThan(560);
    });
});

// The contacts of an engine that says what the test wants of a piece and him.
const told = (
    monkey: MonkeyBody,
    piece: ReturnType<typeof spec>,
): { engine: Engine; contacts: Contacts; body: Body | undefined } => {
    const engine = Engine.create();
    const { bus } = openPage();
    const hand = {
        body: undefined,
        holds: (): boolean => false,
        release: (): void => undefined,
        take: (): void => undefined,
    };
    const pieces = new Pieces([piece], {
        events: bus,
        bounds: { width: 1000, floor: 700 },
        space: engine.world,
        still: { disturb: (): void => undefined },
        hand,
    });
    const contacts = new Contacts(engine, {
        events: bus,
        pieces,
        bombs: { has: (): boolean => false },
        hand,
        monkey: (): MonkeyBody => monkey,
    });
    return { engine, contacts, body: Composite.allBodies(engine.world)[0] };
};

describe('a piece in his way up there', () => {
    // It touches his side, its top so much over his soles: how far he is lifted, and whether he is in front.
    const passed = (
        step: number,
        heading: -1 | 1 = 1,
    ): { up: number; isSensor: boolean } => {
        const monkey = new MonkeyBody(300, 700);
        const { engine, contacts, body } = told(monkey, spec(1, 360, 665));
        const pair = {
            bodyA: body,
            bodyB: monkey.body,
            collision: { depth: 0, normal: { x: 1, y: 0 } },
            isSensor: false,
        };
        Events.trigger(engine, 'collisionActive', { pairs: [pair] });
        const { y } = monkey.position;
        const top = body?.bounds.min.y ?? 0;
        contacts.letPast({
            body: monkey.body,
            heading,
            soles: { x: 300, y: top + step },
        });
        return { up: y - monkey.position.y, isSensor: pair.isSensor };
    };

    it.each([
        ['is stepped onto, a little clear of it', 8, 8.5, false],
        ['is up to 20 px higher', 20, 20.5, false],
        ['is passed in front of when it is taller', 20.1, 0, true],
        ['is nothing at his level', 0, 0, false],
        ['nor lower', -3, 0, false],
    ])('%s', (_what, step, up, isSensor) => {
        expect(passed(step)).toEqual({ up, isSensor });
        // Going the other way, it is behind him.
        expect(passed(step, -1)).toEqual({ up: 0, isSensor: false });
    });
});

describe('a pinned piece found deep in the monkey', () => {
    // Said by the engine of the two, as he goes 3 px per step: it gives no round depth of its own.
    const isInFrontAt = (depth: number): boolean => {
        const monkey = new MonkeyBody(300, 700);
        Body.setVelocity(monkey.body, { x: 3, y: 0 });
        const { engine, body } = told(monkey, spec(1, 360, 665));
        const pair = {
            bodyA: monkey.body,
            bodyB: body,
            collision: { depth },
            isSensor: false,
        };
        Events.trigger(engine, 'collisionStart', { pairs: [pair] });
        return pair.isSensor;
    };

    it.each([
        [
            'was put there, at over 4 px more than he went in the step',
            7.01,
            true,
        ],
        ['only met him, at 4 px more', 7, false],
    ])('%s', (_what, depth, inFront) => {
        expect(isInFrontAt(depth)).toBe(inFront);
    });
});
