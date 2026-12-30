import { describe, expect, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import { lay, loosen, positionOf } from '../physics/world_fixture';
import { MONKEY } from '../../../../assets/game/physics/world';
import { pageOf, playOn, rob, sizes, topOf, type Played } from './playing';

const saidOf = ({ names }: Played): string[] =>
    names('line.said')
        .map((payload) => (payload as { key: string }).key)
        .filter((key) => ['found', 'snatched', 'fedUp'].includes(key));

const isDoing = ({ names }: Played, id: string): boolean =>
    names('behaviour.started').some(
        (each) => (each as { id: string }).id === id,
    );

const isLit = ({ world }: Played): boolean => world.cigaretteState === 'lit';
const isUp = ({ world, monkey }: Played): boolean =>
    monkey.away || world.climb.isUp;

// Where he has a way up onto the page from the road, without the hologram.
const PHONES = sizes.filter((size) => pageOf(size).bounds.width < 700);

const OVER_HIM = { x: 27, y: -102 };

const hasIt = (game: Played): boolean =>
    game.until(() => game.world.cigarette() === undefined, 8);

// Robbed twice, the second time once he has it lit again: he has just taken it back.
const robbedTwice = (
    size: string,
    seed = 5,
    { calm = false, picture = true } = {},
): Played => {
    const game = playOn(pageOf(size, picture), seed, calm);
    for (const turn of [1, 2]) {
        rob(game, OVER_HIM);
        expect(hasIt(game)).toBe(true);
        if (turn === 1) {
            expect(game.until(() => isLit(game), 6)).toBe(true);
            expect(game.monkey.onFloor).toBe(true);
            game.tick(60);
        }
    }
    return game;
};

describe('robbed twice within a minute', () => {
    it.each(['1280x800', '887x941', '375x812', '1920x1080', '320x568'])(
        'he goes up with it unlit, lights it there, smokes for a while and comes down (%s)',
        (size) => {
            for (const seed of [5, 6, 7]) {
                const game = robbedTwice(size, seed);
                const { until, pose, monkey, errors, names } = game;
                expect(saidOf(game)).toEqual(['snatched', 'fedUp']);

                expect(until(() => isLit(game), 25)).toBe(true);
                expect(isUp(game)).toBe(true);
                expect(until(() => pose() === 'perch', 1)).toBe(true);
                expect(until(() => pose() !== 'perch', 70)).toBe(true);
                expect(until(() => monkey.onFloor && !monkey.away, 15)).toBe(
                    true,
                );
                expect(saidOf(game)).toEqual(['snatched', 'fedUp']);
                expect(names('item.freed')).toEqual([]);
                expect(errors).toEqual([]);
            }
        },
    );

    it('he stays there where he climbs nowhere: under reduced motion', () => {
        const game = robbedTwice('1280x800', 5, { calm: true });
        expect(saidOf(game)).toEqual(['snatched', 'snatched']);
        expect(game.until(() => isLit(game), 4)).toBe(true);
        expect(game.monkey.onFloor).toBe(true);
    });

    // He set off so long ago.
    const onHisWay = (size: string, seconds: number, seed = 5): Played => {
        const game = robbedTwice(size, seed);
        game.tick(seconds * 60);
        expect(isLit(game)).toBe(false);
        return game;
    };

    it.each([1, 3, 5])(
        'and again %i s later on his way, he gets it back and goes up again',
        (seconds) => {
            const game = onHisWay('1280x800', seconds);
            rob(game, OVER_HIM);
            expect(hasIt(game)).toBe(true);
            expect(saidOf(game)).toEqual(['snatched', 'fedUp', 'fedUp']);
            expect(game.until(() => isLit(game), 25)).toBe(true);
            expect(isUp(game)).toBe(true);
            expect(game.errors).toEqual([]);
        },
    );

    // He lands on his side, where there is no way up, before he is on his feet again.
    it.each([
        [5, 1],
        [62, 1],
        [4, 0.8],
    ])(
        'he starts again after a bomb that throws him (seed %i, %d s on his way)',
        (seed, seconds) => {
            const game = onHisWay('1280x800', seconds, seed);
            const { world, monkey, until, names, errors } = game;
            world.placeBomb({ x: monkey.position.x + 60, y: 690 });
            expect(until(() => isLit(game), 45)).toBe(true);
            expect(names('monkey.blasted')).toHaveLength(1);
            expect(isUp(game)).toBe(true);
            expect(errors).toEqual([]);
        },
    );

    it.each([1, 3, 6])(
        'he starts again after a hand that takes him, %i s on his way',
        (seconds) => {
            const game = onHisWay('1280x800', seconds);
            const { monkey, until, drag, errors, page } = game;
            drag(
                MONKEY,
                monkey.position,
                { x: 640, y: page.bounds.floor - 45 },
                40,
            );
            expect(until(() => isLit(game), 45)).toBe(true);
            expect(isUp(game)).toBe(true);
            expect(errors).toEqual([]);
        },
    );

    it('he goes on up a page measured again on his way, with the one it gave him back lit', () => {
        for (const seconds of [1, 4]) {
            const game = onHisWay('1280x800', seconds);
            game.resize(pageOf('887x941'));
            expect(game.until(() => isLit(game), 5)).toBe(true);
            expect(game.until(() => game.pose() === 'perch', 30)).toBe(true);
            expect(game.names('cig.lit')).toHaveLength(1);
            expect(game.errors).toEqual([]);
        }
    });

    // He breaks off for a rebuild, and the visitor takes it from him meanwhile.
    const robbedAtWork = (game: Played, to: Point): void => {
        const { world, events, until, monkey, tick } = game;
        loosen(world, 2);
        events.emit('rebuild.requested', undefined);
        expect(until(() => isDoing(game, 'monkey/rebuild'), 3)).toBe(true);
        expect(until(() => !monkey.away && !monkey.hanging, 15)).toBe(true);
        tick(20);
        rob(game, to);
    };

    it('robbed at work on his way, he goes after it once he is done', () => {
        for (const seed of [5, 6, 7, 8]) {
            const game = robbedTwice('1280x800', seed);
            game.tick(60);
            robbedAtWork(game, { x: 150, y: -60 });
            expect(game.until(() => isLit(game), 45)).toBe(true);
            expect(game.names('cig.discarded')).toEqual([]);
            expect(game.errors).toEqual([]);
        }
    });

    it('robbed at work after a long smoke up there, he takes his time to get it', () => {
        for (const seed of [5, 6, 7, 8]) {
            const game = robbedTwice('1280x800', seed);
            expect(game.until(() => game.pose() === 'perch', 30)).toBe(true);
            game.tick(20 * 60);
            robbedAtWork(game, { x: 400, y: -60 });
            expect(game.until(() => isLit(game), 45)).toBe(true);
            expect(game.names('cig.discarded')).toEqual([]);
            expect(game.errors).toEqual([]);
        }
    });

    const smoking = (): Played => {
        const game = robbedTwice('1280x800');
        expect(game.until(() => game.pose() === 'perch', 30)).toBe(true);
        game.tick(5 * 60);
        return game;
    };

    it('he stays on the letter the visitor puts him on meanwhile', () => {
        const game = smoking();
        const { page, monkey, drag, tick, world } = game;
        const letter = page.specs.find(({ text }) => text === 'm');
        const to = { x: letter?.x ?? 0, y: (letter && topOf(letter)) ?? 0 };
        drag(MONKEY, monkey.position, { x: to.x, y: to.y - 40 }, 120);
        tick(60);
        const { x } = monkey.position;
        expect(world.seats.length).toBeGreaterThan(0);
        tick(40 * 60);
        expect(world.seats.length).toBeGreaterThan(0);
        expect(Math.abs(monkey.position.x - x)).toBeLessThan(5);
    });

    it('he does not start over for ever down from there, with a fallen piece in his way', () => {
        let caught = 0;
        for (const size of PHONES) {
            const { specs } = pageOf(size, false);
            const [widest] = specs.toSorted((a, b) => b.width - a.width);
            for (const link of specs.filter(({ kind }) => kind === 'link')) {
                // No roof without the hologram: he sits on the name, and that piece lies across the links below.
                const game = robbedTwice(size, 5, { picture: false });
                const { world, monkey, names, until, errors } = game;
                expect(until(() => game.pose() === 'perch', 30)).toBe(true);
                expect(world.seats.length).toBeGreaterThan(0);
                const { id = -1, height = 0 } = widest ?? {};
                loosen(world, id);
                const y = topOf(link) - height / 2 - 4;
                lay(world, id, { x: link.x, y }, 0);
                // It catches him where he lets go, and he climbs back up from it to the same place.
                const isBack = (): boolean =>
                    names('go.failed').some(
                        (each) =>
                            (each as { reason: string }).reason === 'too long',
                    );
                until(() => monkey.onFloor || isBack(), 90);
                if (isBack()) {
                    caught += 1;
                    game.tick(60 * 60);
                }
                const what = `${size}, on ${link.text}`;
                expect(names('go.failed').length, what).toBeLessThan(5);
                expect(errors, what).toEqual([]);
            }
        }
        expect(caught).toBeGreaterThan(0);
    });

    it('brought down as he lights it, he goes up again and lights it there', () => {
        for (const seed of [5, 6, 7]) {
            const game = robbedTwice('1280x800', seed);
            const { until, pose, world, events, monkey } = game;
            expect(until(() => pose() === 'light', 30)).toBe(true);
            expect(isUp(game)).toBe(true);
            loosen(world, 2);
            events.emit('rebuild.requested', undefined);
            expect(until(() => monkey.onFloor && !monkey.away, 20)).toBe(true);
            expect(until(() => isLit(game), 60)).toBe(true);
            expect(isUp(game)).toBe(true);
            expect(until(() => pose() === 'perch', 2)).toBe(true);
        }
    });

    it('he gets down when his seat goes from under him', () => {
        // No roof without the hologram: he sits on a piece.
        const game = robbedTwice('320x568', 5, { picture: false });
        const { world, monkey, until, drag, pose } = game;
        expect(until(() => pose() === 'perch', 30)).toBe(true);
        game.tick(60);
        const [seat = -1] = world.seats;
        const { x, y } = positionOf(world, seat);
        drag(seat, { x, y }, { x: x + 150, y: y + 200 }, 40);
        expect(until(() => monkey.onFloor, 15)).toBe(true);
        expect(game.errors).toEqual([]);
    });

    it('he has his minute before he tidies up what the visitor broke', () => {
        const game = robbedTwice('1280x800');
        game.tick(4 * 60);
        loosen(game.world, 2);
        game.events.emit('visitor.idle', undefined);
        expect(game.until(() => isLit(game), 25)).toBe(true);
        expect(isUp(game)).toBe(true);
        game.tick(50 * 60);
        expect(game.pose()).toBe('perch');
        expect(isDoing(game, 'monkey/lazy_rebuild')).toBe(false);
        expect(game.until(() => isDoing(game, 'monkey/lazy_rebuild'), 40)).toBe(
            true,
        );
    });

    it('he goes at once where the panel sends him', () => {
        const game = smoking();
        const { world, events, until, monkey } = game;
        const to = world.climb.perches.find(({ far }) => far !== true);
        expect(to).toBeDefined();
        if (to) {
            events.emit('climb.wished', { to: [to] });
            const isThere = (): boolean =>
                game.pose() === 'perch' &&
                Math.abs(monkey.position.x - to.x) < 15;
            expect(until(isThere, 30)).toBe(true);
        }
    });

    it('he does what he is asked in the middle of it', () => {
        const game = robbedTwice('1280x800');
        const { events, until, pose, world } = game;
        until(() => pose() === 'perch', 30);
        loosen(world, 2);
        events.emit('rebuild.requested', undefined);
        expect(until(() => pose() !== 'perch', 3)).toBe(true);
        expect(isDoing(game, 'monkey/rebuild')).toBe(true);
    });
});
