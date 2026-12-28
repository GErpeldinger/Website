import { describe, expect, it } from 'vitest';
import { boxOf } from '../../../../assets/game/physics/edge';
import type { PieceSpec } from '../../../../assets/game/physics/world';
import {
    visitorActions,
    type VisitorAction,
} from '../../../../assets/game/ports/visitor_actions';
import { loosen, positionOf, setup, spec, type Harness } from './world_fixture';

// The pieces a miss leaves in the side of the page. Every draw is 0.5: they lean by 37.5 degrees.
const LEAN = (37.5 * Math.PI) / 180;
type Side = -1 | 1;

const throwAt = ({ world }: Harness, id: number, side: Side): boolean => {
    loosen(world, id);
    world.take(id);
    return world.plant(id, side);
};

const planted = (side: Side = 1, specs?: PieceSpec[]): Harness => {
    const harness = setup(specs && { specs });
    expect(throwAt(harness, 1, side)).toBe(true);
    harness.advance(120);
    return harness;
};

describe('a piece thrown into the side of the page', () => {
    it('flies there, a corner in it, and stays, still away from home', () => {
        const harness = setup();
        const { world, advance, events } = harness;
        throwAt(harness, 1, 1);
        advance(5);
        expect(world.piece(1)).toMatchObject({ taken: true, pinned: false });
        expect(events('item.planted')).toEqual([]);

        advance(115);
        const there = world.piece(1);
        expect(there).toMatchObject({
            taken: false,
            pinned: false,
            held: false,
            angle: LEAN,
        });
        const at = positionOf(world, 1);
        const box = boxOf({ width: 100, height: 40 }, { ...at, angle: LEAN });
        expect(box.right).toBeGreaterThan(1015);
        expect(box.bottom).toBeCloseTo(600);
        advance(300);
        expect(positionOf(world, 1)).toEqual(at);
        expect(world.allHome()).toBe(false);
        expect(world.placements().map(({ id }) => id)).toEqual([1]);
        expect(events('item.restored')).toEqual([]);
        expect(events('item.uprooted')).toEqual([]);
    });

    it('says where it went in, stops dead, and shakes about that point for half a second', () => {
        for (const [side, edge] of [
            [1, 1000],
            [-1, 0],
        ] as const) {
            const harness = setup();
            const { world, advance, events } = harness;
            throwAt(harness, 1, side);
            expect(world.piece(1)?.taken).toBe(true);
            while (events('item.planted').length === 0) {
                advance(1);
            }
            const [hit] = events('item.planted');
            expect(hit).toMatchObject({
                id: 1,
                kind: 'block',
                at: { x: edge },
            });
            expect(hit?.span).toBeGreaterThan(40);

            const away = (): number => {
                const { x, y } = positionOf(world, 1);
                return Math.hypot(x - edge, y - (hit?.at.y ?? 0));
            };
            const angles: number[] = [];
            const xs = [positionOf(world, 1).x];
            const first = away();
            for (let i = 0; i < 30; i++) {
                expect(world.resting).toBe(false);
                advance(1);
                angles.push(world.piece(1)?.angle ?? 0);
                expect(away()).toBeCloseTo(first);
                xs.push(positionOf(world, 1).x);
            }
            expect(Math.max(...angles)).toBeGreaterThan(LEAN + 0.1);
            expect(Math.min(...angles)).toBeLessThan(LEAN - 0.1);
            expect(angles.at(-1)).toBeCloseTo(LEAN);
            expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(2);
            advance(60);
            expect(world.resting).toBe(true);
        }
    });

    it('is out of the side as soon as something takes it', () => {
        const outs: ((harness: Harness) => void)[] = [
            ({ world }): void => {
                loosen(world, 1);
            },
            ({ world }): void => {
                world.take(1);
            },
            ({ world }): void => {
                world.restore(1);
            },
        ];
        for (const out of outs) {
            const harness = planted();
            out(harness);
            harness.advance(30);
            expect(harness.events('item.uprooted')).toEqual([
                { id: 1, kind: 'block' },
            ]);
        }
    });

    it('covers no home, nor another one, even before it is there', () => {
        const specs = [spec(1, 300, 300), spec(2, 600, 300), spec(3, 930, 560)];
        const harness = setup({ specs });
        throwAt(harness, 1, 1);
        throwAt(harness, 2, 1);
        harness.advance(120);

        const box = (id: number): ReturnType<typeof boxOf> =>
            boxOf(
                { width: 100, height: 40 },
                { ...positionOf(harness.world, id), angle: LEAN },
            );
        expect(box(1).bottom).toBeLessThan(540);
        expect(box(2).bottom).toBeLessThan(box(1).top);
    });

    it('goes only if he has it in his hands, and it has room there', () => {
        const { world } = setup({
            specs: [spec(1, 500, 300), spec(2, 500, 200, { width: 1100 })],
        });
        expect(world.plant(1, 1)).toBe(false);
        loosen(world, 1);
        expect(world.plant(1, 1)).toBe(false);
        expect(world.plant(9, 1)).toBe(false);
        expect(world.resting).toBe(false);
        loosen(world, 2);
        world.take(2);
        expect(world.plant(2, 1)).toBe(false);

        expect(world.piece(2)?.taken).toBe(true);
        expect(world.flying).toEqual([]);
    });
});

describe('a planted piece', () => {
    const falls = ({ world, advance }: Harness): void => {
        advance(200);
        expect(positionOf(world, 1).y).toBeGreaterThan(600);
    };

    it('is pulled out by the hand, and falls once let go', () => {
        const harness = planted();
        loosen(harness.world, 1);
        falls(harness);
    });

    it('is thrown by a bomb in reach', () => {
        const harness = planted();
        const { x } = positionOf(harness.world, 1);
        harness.world.placeBomb({ x: x - 100, y: 600 });
        falls(harness);
    });

    it('is swept out by a tornado, and by the end of gravity', () => {
        const swept = planted();
        const at = positionOf(swept.world, 1);
        swept.world.startTornado(at.x - 60);
        swept.advance(30);
        expect(positionOf(swept.world, 1)).not.toEqual(at);

        const adrift = planted();
        adrift.world.setZeroGravity(true);
        adrift.advance(60);
        expect(positionOf(adrift.world, 1)).not.toEqual(at);
        expect(adrift.world.piece(1)?.taken).toBe(false);
    });

    it('gives under a soft shock, and falls under a violent one', () => {
        const struck = (speed: number): Harness => {
            const harness = planted(1, [spec(1, 500, 300), spec(2, 200, 300)]);
            const { x, y } = positionOf(harness.world, 1);
            loosen(harness.world, 2);
            harness.world.take(2);
            harness.world.carry(2, { x: x - 60, y: y - 110 });
            harness.world.letGo(2, { x: 0, y: speed });
            harness.advance(20);
            return harness;
        };

        const soft = struck(6);
        expect(soft.events('item.bumped').length).toBeGreaterThan(0);
        expect(soft.world.piece(1)?.angle).toBeCloseTo(LEAN);
        falls(struck(30));
    });

    it('is taken by the monkey, and flies home, or falls from his hands', () => {
        const harness = planted();
        const { world, advance } = harness;
        expect(world.take(1)).toBe(true);
        expect(world.piece(1)?.taken).toBe(true);
        world.send(1, 'arc');
        advance(200);
        expect(world.allHome()).toBe(true);
        expect(world.take(1)).toBe(false);

        const dropped = planted();
        dropped.world.take(1);
        dropped.world.letGo(1);
        falls(dropped);
    });

    it('is put home by restore, upright', () => {
        const { world, events } = planted();
        world.restore(1);

        expect(world.piece(1)).toMatchObject({
            position: { x: 500, y: 300 },
            angle: 0,
            pinned: true,
        });
        expect(world.allHome()).toBe(true);
        expect(events('item.restored')).toHaveLength(1);
    });

    it('stopped on its way there, goes home the next time', () => {
        const harness = setup();
        const { world, advance } = harness;
        throwAt(harness, 1, 1);
        advance(5);
        world.setZeroGravity(true);
        advance(5);
        expect(world.piece(1)?.taken).toBe(false);
        world.setZeroGravity(false);
        world.take(1);
        world.send(1, 'arc');
        advance(200);

        expect(world.allHome()).toBe(true);
    });

    it('had left home already: it is said freed once, whatever takes it out', () => {
        const outs: ((harness: Harness) => void)[] = [
            ({ world }): void => {
                loosen(world, 1);
            },
            ({ world }): void => {
                world.setZeroGravity(true);
            },
            (harness): void => {
                const { x } = positionOf(harness.world, 1);
                harness.world.placeBomb({ x: x - 100, y: 600 });
                harness.advance(200);
                expect(harness.events('bomb.exploded')).toMatchObject([
                    { freed: [] },
                ]);
            },
        ];
        for (const takeOut of outs) {
            const harness = planted();
            const at = positionOf(harness.world, 1);
            takeOut(harness);
            harness.advance(30);

            expect(positionOf(harness.world, 1)).not.toEqual(at);
            expect(harness.events('item.freed')).toEqual([
                { id: 1, kind: 'block', by: 'grab' },
            ]);
        }
    });

    it('pulled out between two presses of Rebuild, counts one repair', () => {
        const harness = setup();
        const counted: VisitorAction[] = [];
        visitorActions(harness.bus, (action) => counted.push(action));
        throwAt(harness, 1, 1);
        harness.advance(120);

        harness.bus.emit('rebuild.requested', undefined);
        loosen(harness.world, 1);
        harness.bus.emit('rebuild.requested', undefined);

        expect(counted).toEqual(['repairs']);
    });

    it('is not calm, and arcs home rather than hop on nothing', () => {
        const { world, advance } = planted();
        expect(world.loose()).toMatchObject([{ calm: false, onFloor: false }]);
        const heights = (path: 'hop' | 'arc'): number[] => {
            const harness = planted();
            harness.world.send(1, path);
            return Array.from({ length: 30 }, () => {
                harness.advance(1);
                return positionOf(harness.world, 1).y;
            });
        };
        expect(heights('hop')).toEqual(heights('arc'));

        // Back on the floor, it lies still like any other.
        loosen(world, 1);
        advance(300);
        expect(world.loose()).toMatchObject([{ calm: true, onFloor: true }]);
    });
});
