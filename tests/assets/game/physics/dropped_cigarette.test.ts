import { Composite } from 'matter-js';
import { describe, expect, it, vi } from 'vitest';
import { setup, spec, withMonkey } from './world_fixture';

// His cigarette in the world.
// His cigarette in the world.
describe('his cigarette to begin with', () => {
    it('is lit in his mouth, with nothing on the floor', () => {
        const { world } = withMonkey();

        expect(world.cigaretteState).toBe('lit');
        expect(world.cigarette()).toBeUndefined();
    });

    it('can neither be picked up nor lit', () => {
        const { world, events } = withMonkey();

        expect(world.pickUpCigarette(false)).toBe(false);
        expect(world.pickUpCigarette(true)).toBe(false);
        expect(world.lightCigarette()).toBe(false);
        expect(events('cig.discarded')).toEqual([]);
        expect(events('cig.lit')).toEqual([]);
    });

    it('cannot be lost with no monkey', () => {
        const { world } = setup({ specs: [] });

        expect(world.loseCigarette(1, 'hit')).toBe(false);
        expect(world.cigaretteState).toBe('lit');
    });
});

describe('losing it', () => {
    it('drops a body in front of him and says where and why', () => {
        const { world, events } = withMonkey();
        world.step(0);

        expect(world.loseCigarette(1, 'sneeze')).toBe(true);

        const view = world.cigarette();
        expect(world.cigaretteState).toBe('lying');
        expect(view?.x).toBeCloseTo(317, 0);
        expect(view?.y).toBeCloseTo(663, 0);
        expect(events('cig.lost')).toEqual([
            { cause: 'sneeze', at: { x: view?.x, y: view?.y } },
        ]);
    });

    it('drops it behind a monkey who faces left', () => {
        const { world } = withMonkey();

        world.loseCigarette(-1, 'hit');

        expect(world.cigarette()?.x).toBeCloseTo(283, 0);
    });

    it('is lost once, and says so only once', () => {
        const { world, events } = withMonkey();
        world.loseCigarette(1, 'hit');

        expect(world.loseCigarette(1, 'hit')).toBe(false);
        expect(events('cig.lost')).toHaveLength(1);
    });

    it('falls to the floor and lies there, and the page is at rest again', () => {
        const { world, advance } = withMonkey();
        advance(10);
        world.loseCigarette(1, 'hit');
        expect(world.resting).toBe(false);

        advance(240);

        const view = world.cigarette();
        // Lying on the 700 floor, a stick 3 px thick.
        expect(view?.y).toBeGreaterThan(696);
        expect(view?.y).toBeLessThan(700);
        expect(world.resting).toBe(true);
    });

    it('keeps the loop going while it still moves, the monkey and the pieces being still', () => {
        const { world, advance } = withMonkey();
        advance(60);
        expect(world.resting).toBe(true);

        world.loseCigarette(1, 'hit');
        advance(5);

        expect(world.resting).toBe(false);
    });

    it('ignores the pieces: it falls through them, and they through it', () => {
        const { world, advance } = withMonkey({ specs: [spec(0, 317, 600)] });
        advance(5);

        world.loseCigarette(1, 'hit');
        advance(240);

        expect(world.cigarette()?.y).toBeGreaterThan(696);
        expect(world.placements()).toEqual([]);
    });
});

describe('picking it up and lighting it', () => {
    it('removes the body and puts the cigarette in his mouth, unlit, saying nothing', () => {
        const { world, events, advance } = withMonkey();
        world.loseCigarette(1, 'hit');

        expect(world.pickUpCigarette(false)).toBe(true);

        expect(world.cigaretteState).toBe('unlit');
        expect(world.cigarette()).toBeUndefined();
        expect(events('cig.discarded')).toEqual([]);
        // The body is gone from the simulation: the page can rest.
        advance(40);
        expect(world.resting).toBe(true);
    });

    it('says where it lay when he gives up on it', () => {
        const { world, events } = withMonkey();
        world.loseCigarette(1, 'hit');
        const view = world.cigarette();

        expect(world.pickUpCigarette(true)).toBe(true);

        expect(events('cig.discarded')).toEqual([
            { at: { x: view?.x, y: view?.y } },
        ]);
        expect(world.cigaretteState).toBe('unlit');
    });

    it('takes the body out of the simulation, since it is in his mouth now', () => {
        const { world } = withMonkey();
        world.loseCigarette(1, 'hit');
        const remove = vi.spyOn(Composite, 'remove');

        world.pickUpCigarette(false);

        expect(remove).toHaveBeenCalledTimes(1);
        remove.mockRestore();
    });

    it('is picked up once', () => {
        const { world } = withMonkey();
        world.loseCigarette(1, 'hit');
        world.pickUpCigarette(false);

        expect(world.pickUpCigarette(false)).toBe(false);
    });

    it('is lit once, which he says', () => {
        const { world, events } = withMonkey();
        world.loseCigarette(1, 'hit');
        world.pickUpCigarette(false);

        expect(world.lightCigarette()).toBe(true);
        expect(world.cigaretteState).toBe('lit');
        expect(events('cig.lit')).toEqual([undefined]);
        expect(world.lightCigarette()).toBe(false);
        expect(events('cig.lit')).toHaveLength(1);
    });

    it('can be lost again once lit', () => {
        const { world, events } = withMonkey();
        world.loseCigarette(1, 'hit');
        world.pickUpCigarette(false);
        world.lightCigarette();

        expect(world.loseCigarette(1, 'sneeze')).toBe(true);
        expect(events('cig.lost')).toHaveLength(2);
    });
});
