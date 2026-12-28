import { describe, expect, it } from 'vitest';
import { loosen, setup, spec, type Harness } from './world_fixture';

// What a hasty throw leaves at home, but badly put.
const thrown = (lean: number): Harness => {
    const harness = setup();
    loosen(harness.world, 1);
    harness.advance(60);
    expect(harness.world.send(1, 'arc', { lean })).toBe(true);
    harness.advance(200);
    return harness;
};

describe('a piece thrown home badly', () => {
    it.each([0.3, -0.3, Math.PI])(
        'lands there turned by %d, held as a pinned one, and stays so',
        (lean) => {
            const { world, advance, events } = thrown(lean);

            const { home, position } = world.piece(1) ?? {};
            expect(position).toEqual(home);
            expect(world.piece(1)).toMatchObject({
                pinned: true,
                taken: false,
                angle: lean,
            });
            expect(world.placements()).toEqual([
                { id: 1, dx: 0, dy: 0, angle: lean },
            ]);
            expect(world.turned()).toEqual([{ id: 1, homeX: home?.x }]);
            expect(world.loose()).toEqual([]);
            expect(world.allHome()).toBe(false);
            expect(world.resting).toBe(true);
            expect(events('item.restored')).toEqual([]);
            advance(300);
            expect(world.piece(1)?.angle).toBe(lean);
        },
    );

    it('is among none while it flies, nor when it is straight', () => {
        const harness = setup();
        const { world } = harness;
        expect(world.turned()).toEqual([]);
        loosen(world, 1);
        expect(world.turned()).toEqual([]);
        world.send(1, 'arc', { lean: 0.3 });
        harness.advance(5);
        expect(world.turned()).toEqual([]);
        expect(world.piece(1)?.pinned).toBe(false);
    });

    it('leans less when it is long', () => {
        const harness = setup({
            specs: [spec(1, 500, 300, { width: 400 })],
        });
        loosen(harness.world, 1);
        harness.world.send(1, 'arc', { lean: 0.4 });
        harness.advance(200);
        expect(harness.world.piece(1)?.angle).toBeCloseTo(Math.asin(0.2));
    });
});

describe('a turned piece', () => {
    it('is straight once sent home again, and it left once', () => {
        const { world, advance, events } = thrown(0.3);
        const { length } = events('item.freed');
        expect(world.send(1, 'arc')).toBe(true);
        expect(world.turned()).toEqual([]);
        advance(200);

        expect(world.piece(1)).toMatchObject({ pinned: true, angle: 0 });
        expect(world.allHome()).toBe(true);
        expect(world.placements()).toEqual([]);
        expect(events('item.restored')).toEqual([{ id: 1, kind: 'block' }]);
        expect(events('item.freed')).toHaveLength(length);
    });

    it('is straight when it is put back at once', () => {
        const { world } = thrown(0.3);
        world.restore(1);
        expect(world.piece(1)?.angle).toBe(0);
        expect(world.allHome()).toBe(true);
    });

    it('comes loose in the hand and without gravity, then flies home straight', () => {
        const free: ((harness: Harness) => void)[] = [
            ({ world }): void => {
                loosen(world, 1);
            },
            ({ world, advance }): void => {
                world.setZeroGravity(true);
                advance(5);
                world.setZeroGravity(false);
            },
        ];
        for (const by of free) {
            const harness = thrown(0.3);
            const { world, advance } = harness;
            by(harness);
            expect(world.turned()).toEqual([]);
            advance(60);
            expect(world.loose().map(({ id }) => id)).toEqual([1]);
            world.send(1, 'arc');
            advance(200);
            expect(world.allHome()).toBe(true);
        }
    });

    it('is loose, not turned, when its flight is broken', () => {
        const harness = setup();
        const { world, advance } = harness;
        loosen(world, 1);
        world.send(1, 'arc', { lean: 0.3 });
        advance(5);
        world.setZeroGravity(true);
        advance(5);
        expect(world.turned()).toEqual([]);
        expect(world.loose()).toHaveLength(1);
    });
});
