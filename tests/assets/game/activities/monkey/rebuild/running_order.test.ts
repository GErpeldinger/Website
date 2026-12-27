import { afterEach, describe, expect, it, vi } from 'vitest';
import { numbers } from '../../../../../../assets/game/activities/monkey/rebuild/numbers';
import type { Programme } from '../../../../../../assets/game/activities/monkey/rebuild/programme';
import repertoire from '../../../../../../assets/game/activities/monkey/rebuild/repertoire.json';
import { RunningOrder } from '../../../../../../assets/game/activities/monkey/rebuild/running_order';
import type { ShowNumber } from '../../../../../../assets/game/activities/monkey/rebuild/show_number';
import { surprises } from '../../../../../../assets/game/activities/monkey/rebuild/surprises';
import type { Context } from '../../../../../../assets/game/brain/behaviour';
import type { RebuildNumber } from '../../../../../../assets/game/events/game_events';
import { piece, pieces } from '../stage';

const context: Context = { actor: 'monkey', now: 0 };
const names = Object.keys(numbers) as RebuildNumber[];
const { weights, styles, seen } = repertoire;
const never = (): never => {
    throw new Error('It only chooses.');
};

// Every number fits this well now, or not at all: what each does is its own test's business. Its
// offer carries one piece, which says whose it is.
const fits = (by: Partial<Record<RebuildNumber, number>>): void => {
    names.forEach((name, id) => {
        const fit = by[name];
        const number: ShowNumber = () =>
            fit === undefined
                ? undefined
                : { pieces: [piece(id, 0)], fit, run: never };
        vi.spyOn(numbers, name).mockImplementation(number);
    });
};
const show = (over: Partial<Programme> = {}): Programme => ({
    key: '42/7',
    size: 'full',
    pieces: 27,
    style: 'showman',
    opener: undefined,
    surprise: undefined,
    ...over,
});
const next = (order: RunningOrder): string | undefined =>
    names[order.next([], context)?.pieces[0]?.id ?? -1];
const played = (
    count: number,
    over: Partial<Programme> = {},
): (string | undefined)[] => {
    const order = new RunningOrder(show(over));
    return Array.from({ length: count }, () => next(order));
};
// How often each number comes at `turn` (from 0), over many rebuilds.
const shares = (
    turn: number,
    over: Partial<Programme> = {},
): ((name: RebuildNumber) => number) => {
    const rebuilds = 4000;
    const drawn = Array.from(
        { length: rebuilds },
        (_, count) =>
            played(turn + 1, { key: `1/${count.toString()}`, ...over })[turn],
    );
    return (name) => drawn.filter((each) => each === name).length / rebuilds;
};

afterEach(() => {
    vi.restoreAllMocks();
});

describe('the running order of a rebuild', () => {
    it('plays the opener first, however little it fits, then goes on without it', () => {
        fits({ stomp: 1, throw: 1, carry: 0.001 });

        for (let count = 0; count < 20; count++) {
            const [first, second] = played(2, {
                key: `1/${count.toString()}`,
                opener: 'carry',
            });
            expect(first).toBe('carry');
            expect(second).not.toBe('carry');
        }
    });

    it('opens with another number when the opener does not fit', () => {
        fits({ throw: 1 });

        expect(played(1, { opener: 'stomp' })).toEqual(['throw']);
    });

    it('never plays the same twice running while another fits', () => {
        fits({ stomp: 1, throw: 1, carry: 0.001 });

        const numbersPlayed = played(30);

        numbersPlayed.slice(1).forEach((name, before) => {
            expect(name).not.toBe(numbersPlayed[before]);
        });
    });

    it('plays the only one that fits again and again', () => {
        fits({ throw: 1 });

        expect(played(4)).toEqual(['throw', 'throw', 'throw', 'throw']);
    });

    it('has nothing to play when nothing fits', () => {
        fits({});
        const order = new RunningOrder(show({ opener: 'throw' }));
        expect(next(order)).toBeUndefined();

        // It still opens with the opener, once it fits.
        fits({ stomp: 1, throw: 0.001 });
        expect(next(order)).toBe('throw');
    });

    it('stomps no more than the job is worth', () => {
        fits({ stomp: 1 });
        const { one, few, some, full } = repertoire.most.stomp;

        expect(one).toBe(0);
        for (const [size, most] of [
            ['one', one],
            ['few', few],
            ['some', some],
            ['full', full],
        ] as const) {
            expect(
                played(6, { size }).filter((name) => name === 'stomp'),
            ).toHaveLength(most);
        }
    });

    it('counts what it stomped, not what it played between', () => {
        fits({ stomp: 1, throw: 1 });

        expect(
            played(12, { opener: 'stomp' }).filter((name) => name === 'stomp'),
        ).toHaveLength(repertoire.most.stomp.full);
    });

    it('is the same for the same programme, and another for another', () => {
        fits({ stomp: 1, throw: 1, carry: 1 });
        const orders = new Set(
            Array.from({ length: 10 }, (_, count) =>
                played(8, { key: `1/${count.toString()}` }).join(),
            ),
        );

        expect(played(8)).toEqual(played(8));
        expect(orders.size).toBeGreaterThan(5);
    });
});

describe('what goes wrong on the way', () => {
    const order = (size = 27): RunningOrder =>
        new RunningOrder(
            show({ pieces: size, surprise: 'typo', opener: 'throw' }),
        );
    // What comes next with this many pieces away from home: 99 for the typo.
    const at = (running: RunningOrder, out: number): number | undefined =>
        running.next([], {
            ...context,
            loosePieces: pieces(...Array(out).keys()),
        })?.pieces[0]?.id;
    const typoFits = (does: boolean): void => {
        vi.spyOn(surprises.typo, 'number').mockImplementation(() =>
            does ? { pieces: [piece(99, 0)], fit: 1, run: never } : undefined,
        );
    };

    it('comes once half of the pieces are home, and only once', () => {
        fits({ throw: 1, carry: 1 });
        typoFits(true);

        const odd = order();
        expect(at(odd, 14)).not.toBe(99);
        expect(at(odd, 13)).toBe(99);
        expect(at(odd, 12)).not.toBe(99);
        expect(at(order(20), 11)).not.toBe(99);
        expect(at(order(20), 10)).toBe(99);
    });

    it('waits until it fits, and is only what was drawn', () => {
        fits({ throw: 1 });
        typoFits(false);
        const running = order();
        expect(at(running, 9)).not.toBe(99);

        typoFits(true);
        expect(at(running, 5)).toBe(99);
        expect(at(new RunningOrder(show()), 5)).not.toBe(99);
    });

    it('comes at once for a rare number, once, and the opener follows it', () => {
        fits({ throw: 1, carry: 1 });
        vi.spyOn(surprises.whistle, 'number').mockReturnValue({
            pieces: [piece(98, 0)],
            fit: 1,
            run: never,
        });

        for (let count = 0; count < 20; count++) {
            const running = new RunningOrder(
                show({
                    key: `1/${count.toString()}`,
                    surprise: 'whistle',
                    opener: 'carry',
                }),
            );
            expect(at(running, 27)).toBe(98);
            expect(next(running)).toBe('carry');
        }
    });

    it('counts as an armful, which does not follow it', () => {
        fits({ armful: 1, carry: 0.001 });
        typoFits(true);

        for (let count = 0; count < 20; count++) {
            const running = new RunningOrder(
                show({ key: `1/${count.toString()}`, surprise: 'typo' }),
            );
            expect(at(running, 5)).toBe(99);
            expect(next(running)).toBe('carry');
        }
    });
});

describe('the odds of a number', () => {
    it('are its weight, by its style and by how well it fits now', () => {
        fits({ throw: 0.5, carry: 1 });
        const thrown = weights.throw * styles.showman.throw * 0.5;

        expect(shares(0)('throw')).toBeCloseTo(
            thrown / (thrown + weights.carry),
            1,
        );
        fits({ throw: 0.5, armful: 1 });
        const plain = weights.throw * 0.5;
        const scooped = weights.armful * styles.foreman.armful;
        expect(shares(0, { style: 'foreman' })('throw')).toBeCloseTo(
            plain / (plain + scooped),
            1,
        );
    });

    it('go down once it has been played', () => {
        // The stomp opens, then the throw or the carry comes; the third is the one left or, for less,
        // the stomp again.
        fits({ stomp: 1, throw: 1, carry: 1 });
        const share = shares(2, { opener: 'stomp', style: 'grump' })('stomp');

        const again = weights.stomp * styles.grump.stomp * seen;
        const first = weights.throw / (weights.throw + weights.carry);
        expect(share).toBeCloseTo(
            (first * again) / (again + weights.carry) +
                ((1 - first) * again) / (again + weights.throw),
            1,
        );
    });
});
