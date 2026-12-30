import { describe, expect, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import { CIGARETTE, MONKEY } from '../../../../assets/game/physics/world';
import { lay, loosen, positionOf, put } from '../physics/world_fixture';
import {
    layOn,
    pageOf,
    playOn,
    sizes,
    topOf,
    type Named,
    type Played,
} from './playing';

// A whole game for each piece of the page: a second or so alone, and more than the usual limit of 5 s on a busy
// machine.
const LONG = { timeout: 60_000 };

const named = ({ page }: Played, text: string): Named => {
    const piece = page.specs.find((each) => each.text.startsWith(text));
    if (!piece) {
        throw new Error(`Nothing says "${text}".`);
    }
    return piece;
};

const isSuper = ({ log }: Played): boolean =>
    log.some(
        ({ name, payload }) =>
            name === 'behaviour.started' &&
            (payload as { id: string }).id === 'monkey/super',
    );

const has =
    ({ world }: Played) =>
    (): boolean =>
        world.cigarette() === undefined;

// At 887x941, nothing is in reach but by the house, and the leap out of it.
it.each(['1280x800', '887x941', '375x812'])(
    'goes and gets the cigarette the visitor takes and lays on the description, by climbing (%s)',
    (size) => {
        const id = pageOf(size).specs.findIndex(({ text }) =>
            text.startsWith('Je con'),
        );
        const game = layOn(size, id);
        const { monkey, world, until, names, errors } = game;
        // He may have crouched for a jump while the visitor still held it.
        game.tick(10);
        let leaps = 0;
        let leaping = monkey.leaping;

        const isDone = until(() => {
            leaps += !leaping && monkey.leaping ? 1 : 0;
            leaping = monkey.leaping;
            return has(game)();
        }, 12);

        expect(isDone).toBe(true);
        // Up there, not from the road, nor by jumping under it.
        expect(monkey.onFloor).toBe(false);
        expect(
            Math.abs(monkey.position.y - topOf(named(game, 'Je con'))),
        ).toBeLessThan(60);
        expect(leaps).toBe(0);
        expect(isSuper(game)).toBe(false);

        // He lights it, and sits where he covers nothing.
        expect(until(() => world.cigaretteState === 'lit', 8)).toBe(true);
        expect(until(() => world.resting && world.seats.length > 0, 6)).toBe(
            true,
        );
        expect(names('item.freed')).toEqual([]);
        expect(errors).toEqual([]);
    },
);

const SHOWN = [
    '1280x800',
    '887x941',
    '375x812',
    '844x390',
    '320x568',
    '768x1080',
];

describe('the cigarette laid on any piece', LONG, () => {
    it.each(SHOWN)(
        'is his by climbing wherever there is a way (%s)',
        (size) => {
            const times: number[] = [];
            for (const { id, text } of pageOf(size).specs) {
                const game = layOn(size, id);
                const { clock, tick, until, world, names, errors } = game;
                tick(40);
                const isUp = world.quarry.isUp;
                const mayClimb = isUp && !world.quarry.isOutOfReach;
                const from = clock.now();
                const got = until(has(game), 25);

                expect(got, text).toBe(true);
                expect(errors, text).toEqual([]);
                if (mayClimb) {
                    times.push((clock.now() - from) / 1000);
                    expect(isSuper(game), text).toBe(false);
                    expect(names('item.freed'), text).toEqual([]);
                }
            }
            const sorted = times.toSorted((a, b) => a - b);
            expect(sorted.at(-1)).toBeLessThan(12);
            expect(sorted[Math.floor(sorted.length / 2)]).toBeLessThan(9);
        },
    );

    it('is super-monkey’s where there is no way, after he has said so, without a jump', () => {
        const game = layOn('960x1366', 25);
        const { until, world, names } = game;
        expect(until(() => world.quarry.isOutOfReach, 1)).toBe(true);
        expect(until(has(game), 15)).toBe(true);
        expect(isSuper(game)).toBe(true);
        expect(names('line.said')).toContainEqual(
            expect.objectContaining({ key: 'upThere' }),
        );
    });

    it('is left up there, soon, by who is spared the great leaps and has no other way', () => {
        const id = pageOf('1280x800').specs.findIndex(({ text }) =>
            text.startsWith('Je con'),
        );
        const game = layOn('1280x800', id, { calm: true });
        const { until, names, monkey } = game;
        expect(until(() => names('cig.discarded').length > 0, 8)).toBe(true);
        expect(monkey.onFloor).toBe(true);
        expect(isSuper(game)).toBe(false);
    });

    it('is his in the end when the visitor moves it as he climbs', () => {
        const game = layOn('1280x800', 25);
        const { drag, errors, monkey, page, until, world } = game;
        for (const id of [0, 25, 10]) {
            until(() => monkey.hanging, 10);
            const from = world.cigarette();
            const to = page.specs[id];
            if (from && to) {
                drag(CIGARETTE, from, { x: to.x, y: topOf(to) - 8 }, 20);
                // He looks at it again between two moves.
                until(() => world.quarry.lies !== undefined, 2);
            }
        }
        expect(until(has(game), 20)).toBe(true);
        expect(errors).toEqual([]);
    });
});

// As much of him as his body, on the page: less in the picture, where he is smaller.
const HALF = 20;

describe('the page of a phone', LONG, () => {
    it.each([
        ['the photo', 'to its left'],
        ['Je con', 'to its right'],
    ])('has all of him in it while he goes after %s, %s', (text) => {
        for (const steps of [20, 40, 60, 90]) {
            const game = playOn(pageOf('375x812'), steps);
            const { world, monkey, tick, page, until, drag } = game;
            const piece = named(game, text);
            let [left, right] = [Infinity, -Infinity];
            const watch = (): void => {
                const half = HALF * monkey.size;
                left = Math.min(left, monkey.position.x - half);
                right = Math.max(right, monkey.position.x + half);
            };
            world.loseCigarette(1, 'hit');
            tick(18);
            const from = world.cigarette();
            if (from) {
                const to = { x: piece.x, y: topOf(piece) - 8 };
                drag(CIGARETTE, from, to, steps, watch);
            }
            until(() => {
                watch();
                return has(game)();
            }, 12);
            expect(has(game)()).toBe(true);
            expect(left).toBeGreaterThanOrEqual(-0.5);
            expect(right).toBeLessThanOrEqual(page.bounds.width + 0.5);
        }
    });
});

// Taken from him where he sits on the last letter of the first name, and laid on another piece: he looks for
// it where it lies, not where it was.
describe('the cigarette taken from him up there', LONG, () => {
    it.each([
        ['887x941', 'the photo'],
        ['1280x800', 'the photo'],
        ['1280x800', 'Je con'],
        ['375x812', 'the photo'],
    ])(
        'is his again without going down to the road (%s, on %s)',
        (size, text) => {
            const game = playOn(pageOf(size));
            const { page, world, monkey, tick, until, drag, names } = game;
            const e = page.specs.find(({ text: said }) => said === 'e');
            if (!e) {
                throw new Error('There is no letter.');
            }
            put(monkey, { x: e.x, y: topOf(e) - 35 });
            tick(60);
            expect(monkey.onFloor).toBe(false);
            world.loseCigarette(1, 'taken');
            const from = world.cigarette();
            const piece = named(game, text);
            const to = { x: piece.x, y: topOf(piece) - 8 };
            expect(from && drag(CIGARETTE, from, to, 30)).toBe(true);

            const wasOnRoad: boolean[] = [];
            const isDone = until(() => {
                wasOnRoad.push(monkey.onFloor);
                return has(game)();
            }, 12);
            expect(isDone).toBe(true);
            expect(wasOnRoad).not.toContain(true);
            expect(names('monkey.hit')).toEqual([]);
            expect(names('item.freed')).toEqual([]);
        },
    );
});

describe('the cigarette held over him, not up on the page', LONG, () => {
    // Where he stands, the hand stays 100 px to his side, over the road.
    const holdBeside = (game: Played, up: number): void => {
        const { world, monkey, page, tick } = game;
        world.loseCigarette(1, 'taken');
        const from = world.cigarette();
        const { x } = monkey.position;
        const to = {
            x: x + (x < page.bounds.width / 2 ? 100 : -100),
            y: page.bounds.floor - up,
        };
        if (!from) {
            throw new Error('He still has it.');
        }
        world.grab(CIGARETTE, from);
        for (let step = 1; step <= 20; step++) {
            world.drag({
                x: from.x + ((to.x - from.x) * step) / 20,
                y: from.y + ((to.y - from.y) * step) / 20,
            });
            tick();
        }
    };

    it.each(['375x812', '320x568', '844x390'])(
        'is followed from a fallen letter as from the road (%s)',
        (size) => {
            const game = playOn(pageOf(size));
            const { page, world, monkey, tick, until } = game;
            const id = page.specs.findIndex(({ text }) => text === 'r');
            const x = page.bounds.width / 2;
            loosen(world, id);
            tick(30);
            lay(world, id, { x, y: page.bounds.floor - 12 }, Math.PI / 2);
            tick(60);
            const letter = positionOf(world, id);
            put(monkey, { x: letter.x, y: letter.y - 60 });
            tick(40);
            expect(monkey.onFloor).toBe(false);
            expect(monkey.grounded).toBe(true);

            holdBeside(game, 180);
            expect(until(has(game), 5)).toBe(true);
        },
    );
});

describe('put down by the hand', LONG, () => {
    it.each(['1280x800', '375x812'])(
        'he stands on any piece and keeps his cigarette (%s)',
        (size) => {
            for (const { id, text, x, width } of pageOf(size).specs) {
                for (const [dy, part] of [
                    [-50, 0.35],
                    [-36, 0.65],
                    [-20, 0.2],
                    [0, 0.8],
                    [25, 0.5],
                ] as const) {
                    const game = playOn(pageOf(size), 3 + id);
                    const { drag, monkey, names, page, tick } = game;
                    const piece = page.specs[id];
                    const to: Point = {
                        x: x + width * (part - 0.5),
                        y: (piece ? topOf(piece) : 0) + dy,
                    };
                    drag(MONKEY, monkey.position, to, 120);
                    tick(300);
                    expect(monkey.onFloor, `${text} ${String(dy)}`).toBe(false);
                    expect(names('cig.lost')).toEqual([]);
                }
            }
        },
    );
});

// The pieces he has a way to from the road, of all of them.
const reached = (size: string, picture: boolean): string => {
    const { page, world } = playOn(pageOf(size, picture));
    const { width } = page.bounds;
    const has = page.specs.filter(
        (piece) =>
            world.climb.wayFrom(width / 2, {
                reach: { x: piece.x, y: topOf(piece) - 4 },
            }) !== undefined,
    ).length;
    return has === page.specs.length ? 'all' : has === 0 ? 'none' : 'some';
};

describe('the ways up, by the size of the window', LONG, () => {
    // The page is too far over the roof there: these windows are higher than any screen shows.
    const CUT_OFF = ['960x1366'];

    it('lead to every piece with the hologram', () => {
        const none = sizes.filter((size) => reached(size, true) === 'none');
        expect(none.toSorted()).toEqual(CUT_OFF.toSorted());
    });

    it('lead somewhere on most pages without it', () => {
        const some = sizes.filter((size) => reached(size, false) !== 'none');
        expect(some.length / sizes.length).toBeGreaterThan(0.58);
    });
});

describe('the cigarette out of his reach, on a fallen piece in his way', () => {
    it('he grumbles at it from where he is stopped, and keeps trying', () => {
        const game = playOn(pageOf('375x812'), 1);
        const { world, monkey, tick, until, errors, names } = game;
        for (const id of [10, 20, 23, 1, 25, 19]) {
            loosen(world, id);
        }
        tick(90);
        put(monkey, { x: 115, y: 693 });
        tick(5);
        world.loseCigarette(1, 'hit');
        const from = world.cigarette() ?? monkey.position;
        game.drag(CIGARETTE, from, { x: 241, y: 590 }, 20);
        const isGrumbling = (): boolean =>
            names('line.said').some(
                (said) => (said as { key: string }).key === 'upThere',
            );
        expect(until(isGrumbling, 10)).toBe(true);
        expect(until(() => world.cigaretteState === 'lit', 40)).toBe(true);
        expect(errors).toEqual([]);
    });
});
