import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { MONKEY } from '../../../../assets/game/physics/world';
import {
    loosen,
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
        loosen(world, 1, { x: 0, y: 12 });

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
        Body.setPosition(monkey.body, { x: 995, y: 665 });
        Body.setVelocity(monkey.body, { x: 6, y: 0 });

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

    it('frees a pinned piece struck by a piece at more than 2.2 px per step', () => {
        const { world, events, advance } = withMonkey({
            specs: [spec(1, 600, 300), spec(2, 480, 300)],
        });
        loosen(world, 2, { x: 5, y: 0 });

        advance(30);

        expect(events('item.freed')).toContainEqual({
            id: 1,
            kind: 'block',
            by: 'impact',
        });
    });

    it('frees it after a hard fall onto it', () => {
        const { monkey, events, advance } = withMonkey({
            specs: [spec(1, 300, 500)],
        });
        Body.setPosition(monkey.body, { x: 300, y: 480 - 35 - 200 });

        advance(60);

        expect(events('item.freed')).toEqual([
            { id: 1, kind: 'block', by: 'impact' },
        ]);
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

    it('hops a low obstacle and goes on', () => {
        const { monkey, advance } = withMonkey({
            specs: [spec(1, 500, 680, { width: 40, height: 40 })],
        });
        monkey.goTo(700, 3);

        advance(400);

        expect(monkey.position.x).toBeGreaterThan(680);
        expect(monkey.destination).toBeUndefined();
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
        Body.setPosition(monkey.body, { x: 300, y: 540 });
        Body.setVelocity(monkey.body, { x: 0, y: 0 });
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
        Body.setPosition(monkey.body, { x: 295, y: 300 });
        Body.setVelocity(monkey.body, { x: 3, y: 0 });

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
