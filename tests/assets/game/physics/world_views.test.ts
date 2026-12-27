import { describe, expect, it } from 'vitest';
import { setup } from './world_fixture';

// What the world shows of its bombs and its tornado, for the effects layer to draw.
describe('bombs', () => {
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

describe('tornado', () => {
    it('is absent until one starts, and once it ends', () => {
        const { world, tickClock } = setup({ specs: [] });
        expect(world.tornado()).toBeUndefined();

        world.startTornado(500);
        expect(world.tornado()).toEqual({ x: 500, phase: 0 });

        tickClock(5200);
        expect(world.tornado()).toBeUndefined();
    });

    it('gives the axis and the sway as the air moves them', () => {
        const { world, advance } = setup({ specs: [] });
        world.startTornado(500);

        advance(10);

        const view = world.tornado();
        expect(view?.phase).toBeCloseTo(1.6);
        expect(view?.x).not.toBe(500);
    });
});
