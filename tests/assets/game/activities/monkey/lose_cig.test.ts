import { describe, expect, it } from 'vitest';
import { BURNT } from '../../../../../assets/game/activities/monkey/burnt';
import flinch from '../../../../../assets/game/activities/monkey/flinch';
import loseCig from '../../../../../assets/game/activities/monkey/lose_cig';
import type {
    GameEvents,
    HitAgainst,
} from '../../../../../assets/game/events/game_events';
import { stage, type LiveContext } from './stage';

// He has it lit, is free, and the dice are on the table.
const free = (over: LiveContext = {}): LiveContext => ({
    hasCigarette: true,
    free: true,
    roll: 0,
    running: [],
    ...over,
});

const hit = (against: HitAgainst): GameEvents['monkey.hit'] => ({
    speed: 9,
    against,
});

const fall = { type: 'lose', cause: 'hit' };

// What a hit makes him ask of his body, in that context.
const requests = (
    context: LiveContext,
    against: HitAgainst = 'piece',
): readonly unknown[] => {
    const { events, motor } = stage({ lose_cig: loseCig }, { context });
    events.emit('monkey.hit', hit(against));
    return motor.requests;
};

describe('a hit that knocks the cigarette off', () => {
    it('is a reflex that makes it fall, asked of the body’s overlay', () => {
        const { events, motor, log } = stage(
            { lose_cig: loseCig },
            { context: free() },
        );

        events.emit('monkey.hit', hit('piece'));

        expect(log).toEqual(['+monkey/lose_cig']);
        expect(motor.requests).toEqual([fall]);
        expect(motor.layers).toEqual(['overlay']);
    });

    it('takes the place of the flinch, which would have run on the same hit', () => {
        const { events, motor, log } = stage(
            { lose_cig: loseCig, flinch },
            { context: free() },
        );

        events.emit('monkey.hit', hit('floor'));

        expect(log).toEqual(['+monkey/lose_cig']);
        expect(motor.requests).toEqual([fall]);
    });

    it('leaves the flinch to a hit that does not', () => {
        const { events, motor, log } = stage(
            { lose_cig: loseCig, flinch },
            { context: free({ roll: 0.9 }) },
        );

        events.emit('monkey.hit', hit('piece'));

        expect(log).toEqual(['+monkey/flinch', 'hurt']);
        expect(motor.requests).toEqual([
            { type: 'mood', mood: 'scared', ms: 900 },
        ]);
    });

    it.each([
        { against: 'piece', chance: 0.5 },
        { against: 'floor', chance: 0.6 },
    ] as const)(
        'falls to a $against when the dice are below $chance',
        ({ against, chance }) => {
            expect(requests(free({ roll: chance - 0.001 }), against)).toEqual([
                fall,
            ]);
            expect(requests(free({ roll: chance }), against)).toEqual([]);
        },
    );

    it.each(['bomb', 'monkey', 'wall'] as const)(
        'does not fall to a hit against the %s',
        (against) => {
            expect(requests(free(), against)).toEqual([]);
        },
    );

    it('does not fall without the dice being told', () => {
        expect(requests({ hasCigarette: true, free: true })).toEqual([]);
    });
});

describe('when he cannot lose it', () => {
    it.each<[string, LiveContext]>([
        ['has it already on the floor, or being lit', { hasCigarette: false }],
        ['does not know whether he has it', { hasCigarette: undefined }],
        ['is out of the page or in the visitor’s hand', { free: false }],
        ['does not know whether he is free', { free: undefined }],
        ['is rebuilding', { running: ['monkey/rebuild'] }],
        ['is hurrying', { running: ['monkey/hurry'] }],
        ['is tidying up slowly', { running: ['monkey/lazy_rebuild'] }],
        ['is burnt: a blast does not make him lose it', { running: [BURNT] }],
    ])('%s', (_, over) => {
        expect(requests(free(over))).toEqual([]);
    });

    it('loses it while something else runs, a flee for one', () => {
        expect(requests(free({ running: ['monkey/flee'] }), 'floor')).toEqual([
            fall,
        ]);
    });

    it('ignores what is not a hit', () => {
        const { events, motor } = stage(
            { lose_cig: loseCig },
            { context: free() },
        );

        events.emit('monkey.landed', { speed: 9 });

        expect(motor.requests).toEqual([]);
        expect(loseCig.canStart({ actor: 'monkey', now: 0, ...free() })).toBe(
            false,
        );
    });
});
