import { describe, expect, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import { CIGARETTE } from '../../../../assets/game/physics/world';
import { lay, loosen, positionOf, put } from '../physics/world_fixture';
import { pageOf, playOn, topOf, type Played } from './playing';

interface Seat extends Point {
    roof: boolean;
}

// On top of each letter of the name, and on each roof he has a way to.
const seatsOf = (size: string): Seat[] => {
    const { page, world } = playOn(pageOf(size));
    return [
        ...page.specs
            .filter(({ kind }) => kind === 'letter')
            .map((letter) => ({ x: letter.x, y: topOf(letter), roof: false })),
        ...world.climb.perches
            .filter(({ far }) => far === true)
            .map(({ x, y }) => ({ x, y, roof: true })),
    ];
};

const sit = (game: Played, { x, y, roof }: Seat): void => {
    const { events, monkey, pose, tick, until } = game;
    if (roof) {
        events.emit('climb.wished', { to: [{ x, y }] });
        expect(until(() => pose() === 'perch', 30)).toBe(true);
    } else {
        put(monkey, { x, y: y - 36 });
    }
    tick(60);
    expect(monkey.onFloor).toBe(false);
};

// These pieces have fallen, and he is on that letter of the name.
const PILES: [string, number, number[], number][] = [
    // "Bonjour,", an l, an a, an e, a p and the photo.
    ['375x812', 65, [6, 9, 4, 12, 0, 24], 8],
    ['1920x1080', 570, [21], 1],
    ['1920x1080', 656, [0, 9, 21], 10],
    ['1280x800', 397, [21, 3, 9, 16, 25, 10], 1],
];

// How often he starts to climb from one same place, at most.
const mostTries = (game: Played, done: () => boolean, s: number): number => {
    const { monkey, pose, until } = game;
    const tries = new Map<string, number>();
    let last = pose();
    until(() => {
        const now = pose();
        if (now !== last && now === 'pullup') {
            const at = [monkey.position.x, monkey.position.y]
                .map((each) => Math.round(each / 10))
                .join();
            tries.set(at, (tries.get(at) ?? 0) + 1);
        }
        last = now;
        return done();
    }, s);
    return Math.max(0, ...tries.values());
};

// Where on the road the hand lets go of it, from under him, in px.
const ASIDE = [0, -30, 30, -120, 120];

describe('his cigarette on the road under him', { timeout: 60_000 }, () => {
    it.each(['375x812', '887x941', '1280x800', '1920x1080'])(
        'has him get down from the name or a roof, and light it (%s)',
        (size) => {
            const { floor, width } = pageOf(size).bounds;
            seatsOf(size).forEach((seat, index) => {
                const knock = index % 2 === 0 ? 'sneeze' : 'hit';
                for (const [turn, cause] of (
                    ['taken', knock] as const
                ).entries()) {
                    const game = playOn(pageOf(size), 3 + index * 2 + turn);
                    const { world, drag, names, errors } = game;
                    sit(game, seat);
                    world.loseCigarette(index % 3 === 0 ? -1 : 1, cause);
                    const from = world.cigarette();
                    const aside = ASIDE[(index + turn) % ASIDE.length] ?? 0;
                    const x = Math.max(
                        20,
                        Math.min(width - 20, seat.x + aside),
                    );
                    if (cause === 'taken' && from) {
                        drag(CIGARETTE, from, { x, y: floor - 30 }, 40);
                    }
                    const isLit = (): boolean => world.cigaretteState === 'lit';
                    const what = `${cause}, ${String(aside)} from ${String(seat.x)}`;

                    expect(mostTries(game, isLit, 20), what).toBeLessThan(3);
                    expect(isLit(), what).toBe(true);
                    expect(names('cig.discarded'), what).toEqual([]);
                    expect(errors).toEqual([]);
                }
            });
        },
    );

    it.each(PILES)(
        'has him get past the fallen pieces that catch him (%s, %i)',
        (size, seed, fallen, nth) => {
            for (const cause of ['taken', 'sneeze', 'hit'] as const) {
                const game = playOn(pageOf(size), seed);
                const { world, page, names, tick } = game;
                for (const id of fallen) {
                    loosen(world, id);
                }
                tick(120);
                const letter = page.specs.filter(
                    ({ kind }) => kind === 'letter',
                )[nth];
                expect(letter).toBeDefined();
                if (letter) {
                    const { x } = letter;
                    sit(game, { x, y: topOf(letter), roof: false });
                    world.loseCigarette(1, cause);
                    const from = world.cigarette();
                    if (from) {
                        const y = page.bounds.floor - 30;
                        game.drag(CIGARETTE, from, { x, y }, 40);
                    }
                }
                const isLit = (): boolean => world.cigaretteState === 'lit';

                expect(mostTries(game, isLit, 20), cause).toBeLessThan(3);
                expect(isLit(), cause).toBe(true);
                expect(names('cig.discarded'), cause).toEqual([]);
            }
        },
    );
});

describe('his cigarette back in his mouth on a fallen piece', () => {
    it('has him light it up there once it has kept him from getting down', () => {
        const { specs } = pageOf('375x812');
        const [widest] = specs.toSorted((a, b) => b.width - a.width);
        const word = specs.find(({ text }) => text === 'web');
        const link = specs.findLast(({ kind }) => kind === 'link');
        const surname = specs.findIndex(({ text }) => text === 'E');
        const letters = specs
            .slice(0, surname)
            .filter(({ kind }) => kind === 'letter');
        let kept = 0;
        for (const letter of letters) {
            const game = playOn(pageOf('375x812'), 1);
            const { world, monkey, tick, until, names, errors } = game;
            // One lies across the links under the name, and he is on another, on top of the letter.
            for (const [piece, on] of [
                [widest, link],
                [word, letter],
            ]) {
                if (!piece || !on) {
                    throw new Error('It is not on the page any more.');
                }
                loosen(world, piece.id);
                const y = topOf(on) - piece.height / 2 - 4;
                lay(world, piece.id, { x: on.x, y }, 0);
            }
            tick(90);
            const { x, y } = positionOf(world, word?.id ?? -1);
            put(monkey, { x, y: y - (word?.height ?? 0) / 2 - 40 });
            tick(60);
            expect(monkey.onFloor, letter.text).toBe(false);
            world.loseCigarette(1, 'hit');
            const from = world.cigarette() ?? monkey.position;
            const to = { x: monkey.position.x + 30, y: monkey.position.y };
            game.drag(CIGARETTE, from, to, 20);
            expect(
                until(() => world.cigaretteState === 'lit', 25),
                letter.text,
            ).toBe(true);
            // Neither a place to stay nor a way down.
            if (names('go.failed').length >= 2) {
                kept += 1;
                expect(monkey.onFloor, letter.text).toBe(false);
            }
            expect(names('go.failed').length, letter.text).toBeLessThan(5);
            expect(errors).toEqual([]);
        }
        expect(kept).toBeGreaterThan(0);
    });
});
