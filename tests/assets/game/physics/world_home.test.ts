import { describe, expect, it } from 'vitest';
import { MONKEY, type PieceSpec } from '../../../../assets/game/physics/world';
import { homePage, type PageName } from './home_page';
import { loosen, put, withMonkey } from './world_fixture';

const PAGES: PageName[] = ['desktop', 'phone', 'small'];

// A letter's place has an open side at the ends of a line: he may stay there.
const inside = (specs: PieceSpec[]): PieceSpec[] => {
    const letters = specs.filter(({ kind }) => kind === 'letter');
    return letters.filter(
        ({ y }, at) => letters[at - 1]?.y === y && letters[at + 1]?.y === y,
    );
};

// The home page itself: the holes its letters leave, and where he may stand on them.
describe('the monkey among the letters of the home page', () => {
    it.each(PAGES)(
        'comes down on an edge from the hole of each letter the hand slides him in (%s)',
        (name) => {
            const page = homePage(name);
            const holes = inside(page.specs);
            expect(holes).toHaveLength(16);
            for (const { id, x, y } of holes) {
                const { world, monkey, events, advance } = withMonkey(page);
                loosen(world, id);
                world.take(id);
                put(monkey, { x, y: y - 100 });
                world.grab(MONKEY, { x, y: y - 100 });
                for (let to = y - 100; to < y; to += 2) {
                    world.drag({ x, y: to });
                    advance(1);
                }
                advance(30);
                world.release({ x: 0, y: 0 });
                advance(120);

                expect(monkey.grounded, `letter ${String(id)}`).toBe(true);
                const tops = page.specs.map((of) => of.y - of.height / 2);
                const nearest = Math.min(
                    ...[...tops, page.bounds.floor].map((top) =>
                        Math.abs(top - monkey.soles.y),
                    ),
                );
                expect(nearest, `letter ${String(id)}`).toBeLessThan(1);
                expect(monkey.soles.y).toBeGreaterThan(y);
                expect(events('item.freed').map((freed) => freed.id)).toEqual([
                    id,
                ]);
            }
        },
    );

    it.each<[PageName, number, number]>([
        ['desktop', 400, 132.4],
        ['desktop', 590, 238.1],
        ['phone', 200, 83.3],
    ])('rests on top of the name where he fits (%s, at %i)', (name, x, top) => {
        const { world, monkey, advance } = withMonkey(homePage(name));
        put(monkey, { x, y: top - 40 });

        advance(300);

        expect(monkey.position.x).toBeCloseTo(x, -1);
        expect(monkey.position.y).toBeCloseTo(top - 35, 0);
        expect(world.resting).toBe(true);
    });

    it('stands on top of the greeting with his head out of the page', () => {
        const { monkey, advance } = withMonkey(homePage('small'));
        put(monkey, { x: 80, y: -28 });

        advance(120);

        expect(monkey.onFloor).toBe(false);
        expect(monkey.grounded).toBe(true);
        expect(monkey.position.y).toBeGreaterThan(-35);
    });
});
