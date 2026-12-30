import { describe, expect, it } from 'vitest';
import { roofOf } from '../../../../assets/game/physics/roof_way';
import { MONKEY, type Perch } from '../../../../assets/game/physics/world';
import { pageOf, playOn, sizes, type Played } from './playing';

const roofsOf = ({ world }: Played): Perch[] =>
    world.climb.perches.filter(({ far }) => far === true);

// Every way he takes from the road from now on, whoever sent him.
const taking = ({ page, world: { climb: on } }: Played): string[] => {
    const took: string[] = [];
    const passed = on.passed.bind(on);
    on.passed = (step): void => {
        if (step.part === 1) {
            const { roofs } = page.backdrop;
            took.push((roofs && roofOf(roofs, step.id))?.by ?? '');
        }
        passed(step);
    };
    return took;
};

// Whether, sent there, he sits at that place of the roof.
const climb = (game: Played, to: Perch, by?: string): boolean => {
    const { events, log, monkey, tick, until } = game;
    events.emit('climb.wished', {
        to: [{ x: to.x, y: to.y }],
        ...(by !== undefined && { by }),
    });
    const start = log.length;
    tick(5);
    const isDone = until(
        () =>
            log
                .slice(start)
                .some(
                    ({ name, payload }) =>
                        name === 'behaviour.ended' &&
                        (payload as { id: string }).id === 'monkey/climb_up',
                ) ||
            (monkey.away &&
                Math.abs(monkey.position.x - to.x) < 4 &&
                Math.abs(monkey.soles.y - to.y) < 40),
        30,
    );
    return isDone && monkey.away;
};

const backOnTheRoad = (
    { drag, monkey, page, tick, until, world }: Played,
    x: number,
): void => {
    const { floor } = page.bounds;
    drag(MONKEY, monkey.position, { x, y: floor - 45 }, 60);
    // Dropped too fast, he goes and gets his cigarette first.
    until(() => world.cigarette() === undefined, 20);
    tick(240);
};

// What of the scene he stands on, by the way he takes.
const STEPPED: Record<string, string[]> = {
    car: ['car', 'car', 'gable'],
    'car awning': ['car', 'car', 'awning'],
};

describe('the ways onto the roof', () => {
    // Not on a phone, where the board lies over the roof.
    it.each(['887x941', '1280x800', '768x941@1.5', '1920x1080'])(
        'are the car, the awning from it, and every pipe in sight (%s)',
        (size) => {
            const { by = [] } = roofsOf(playOn(pageOf(size)))[0] ?? {};
            expect(by).toEqual(
                expect.arrayContaining(['gable 2', 'wing 1', 'car awning']),
            );
            for (const way of by) {
                for (const which of [0, -1]) {
                    const game = playOn(pageOf(size));
                    const roofs = roofsOf(game);
                    const to = roofs.at(which);
                    const took = taking(game);
                    expect(to && climb(game, to, way)).toBe(true);
                    expect(took).toEqual([way]);
                    const steps = game
                        .names('monkey.stepped')
                        .map((payload) => (payload as { on: string }).on);
                    expect(steps.slice(0, 3)).toEqual(STEPPED[way] ?? []);
                    expect(game.names('item.freed')).toEqual([]);
                    expect(game.errors).toEqual([]);
                }
            }
        },
    );

    it('are never the same twice in a row, and all of them in the end', () => {
        const game = playOn(pageOf('887x941'), 5);
        const roofs = roofsOf(game);
        const took = taking(game);
        for (let turn = 0; turn < 18; turn++) {
            const to = roofs[turn % roofs.length];
            backOnTheRoad(game, 100 + ((turn * 397) % 700));
            expect(to && climb(game, to)).toBe(true);
        }
        expect(took.length).toBeGreaterThanOrEqual(16);
        expect(took.filter((way, turn) => way === took[turn - 1])).toEqual([]);
        expect(new Set(took)).toEqual(
            new Set(['gable 2', 'wing 1', 'car', 'car awning']),
        );
    });

    it('are the pipes only under reduced motion', () => {
        const game = playOn(pageOf('887x941'), 5, true);
        const [to] = roofsOf(game);
        const took = taking(game);
        expect(to && climb(game, to, 'car awning')).toBe(false);
        expect(took).toEqual([]);
        expect(to && climb(game, to)).toBe(true);
        expect(took).toEqual([expect.stringMatching(/^(gable|wing)/)]);
    });

    it('go by the car and the awning in every window, and from the car alone where that leap is a short one', () => {
        const without = sizes.filter(
            (size) =>
                !pageOf(size).backdrop.roofs?.all.some(
                    ({ by }) => by === 'car awning',
                ),
        );
        expect(without).toEqual([]);
        const direct = sizes.filter((size) =>
            pageOf(size).backdrop.roofs?.all.some(({ by }) => by === 'car'),
        );
        expect(direct).toContain('887x941');
        expect(direct).toContain('375x812');
        expect(direct).not.toContain('1280x800');
        expect(direct).not.toContain('1920x1080');
    });

    // How high his hands go over what they reach from the road, in px, and his highest without gathering himself.
    it('never ask for a leap over his usual one', () => {
        for (const size of sizes) {
            for (const { links } of pageOf(size).backdrop.roofs?.all ?? []) {
                for (const [index, { kind, to }] of links.entries()) {
                    const from = links[index - 1]?.to;
                    if (kind === 'leap' && from) {
                        expect(from.y - to.y - 79, size).toBeLessThan(140);
                    }
                }
            }
        }
    });
});
