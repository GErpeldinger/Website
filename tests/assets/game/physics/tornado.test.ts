import { describe, expect, it } from 'vitest';
import { place, setup, spec, withMonkey } from './world_fixture';

describe('the tornado', () => {
    it('does not start under reduced motion', () => {
        const { world, events } = setup({ reducedMotion: true });

        expect(world.startTornado(500)).toBe(false);

        expect(events('tornado.started')).toEqual([]);
    });

    it('starts once, and is not restarted while it runs', () => {
        const { world, events } = setup();

        expect(world.startTornado(500)).toBe(true);
        expect(world.startTornado(300)).toBe(false);

        expect(events('tornado.started')).toEqual([{ x: 500 }]);
    });

    it('sweeps the pieces in reach up and away from the page', () => {
        const { world, advance, events } = setup({
            specs: [spec(1, 520, 600), spec(2, 900, 600)],
        });

        world.startTornado(500);
        advance(20);

        expect(events('item.freed')).toEqual([
            { id: 1, kind: 'block', by: 'tornado' },
        ]);
        expect(place(world, 1).dy).toBeLessThan(-50);
        expect(world.placements().map((p) => p.id)).toEqual([1]);
    });

    it('follows the pointer, slowly', () => {
        const without = setup({ specs: [spec(1, 900, 600)] });
        without.world.startTornado(500);
        without.advance(100);
        expect(without.world.placements()).toEqual([]);

        const aimed = setup({ specs: [spec(1, 900, 600)] });
        aimed.world.startTornado(500);
        aimed.world.aim(900);
        aimed.advance(100);
        expect(aimed.events('item.freed')).toEqual([
            { id: 1, kind: 'block', by: 'tornado' },
        ]);
    });

    it('takes a bomb in its reach up with it', () => {
        const { world, advance, tickClock, events } = setup({ specs: [] });
        world.placeBomb({ x: 500, y: 650 });
        world.startTornado(500);

        advance(30);
        tickClock(1500);

        const [exploded] = events('bomb.exploded');
        expect(exploded?.at.y).toBeLessThan(500);
    });

    it('leaves a bomb out of its reach alone', () => {
        const { world, advance, tickClock, events } = setup({ specs: [] });
        // 300 px from the axis: just out of reach, where a pull would still lift it.
        world.placeBomb({ x: 800, y: 300 });
        world.startTornado(500);

        advance(30);
        tickClock(1500);

        const [exploded] = events('bomb.exploded');
        expect(exploded?.at.y).toBeGreaterThan(350);
    });

    it('lasts 5.2 s, then lets a new one start', () => {
        const { world, events, tickClock } = setup();
        world.startTornado(500);

        tickClock(5199);
        expect(events('tornado.ended')).toEqual([]);
        tickClock(1);

        expect(events('tornado.ended')).toEqual([undefined]);
        expect(world.startTornado(500)).toBe(true);
    });

    it('leaves no wait behind when the page is measured again', () => {
        const { world, clock } = setup();
        world.startTornado(500);

        world.dispose();

        expect(clock.next()).toBeUndefined();
    });

    it('ignores a pointer when no tornado runs', () => {
        const { world, log } = setup();

        world.aim(300);

        expect(log).toEqual([]);
    });

    it('does not drift towards a pointer seen before it started', () => {
        const { world, advance } = setup();
        world.aim(900);

        world.startTornado(200);
        advance(120);

        expect(world.tornado()?.x).toBeLessThan(230);
    });

    it('drifts towards the pointer once it runs', () => {
        const { world, advance } = setup();
        world.startTornado(200);

        world.aim(900);
        advance(120);

        expect(world.tornado()?.x).toBeGreaterThan(300);
    });
});

describe('what the effects layer sees of it', () => {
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

describe('a tornado passing over the cigarette', () => {
    it('sweeps it up and the ceiling and walls keep it in the page', () => {
        const { world, advance } = withMonkey();
        world.loseCigarette(1, 'hit');
        advance(200);

        world.startTornado(317);
        advance(30);
        expect(world.cigarette()?.y).toBeLessThan(500);

        advance(300);
        const view = world.cigarette();
        expect(view?.y).toBeGreaterThan(0);
        expect(view?.x).toBeGreaterThan(0);
        expect(view?.x).toBeLessThan(1000);
    });

    it('leaves it alone when it is out of its reach', () => {
        const { world, advance } = withMonkey();
        world.loseCigarette(1, 'hit');
        advance(200);

        world.startTornado(900);
        advance(30);

        expect(world.cigarette()?.y).toBeGreaterThan(690);
    });
});
