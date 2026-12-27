import { describe, expect, it, vi } from 'vitest';
import {
    deservesStruggle,
    gagFor,
    haul,
    HAUL_LINES,
    haulOf,
} from '../../../../../../assets/game/activities/monkey/rebuild/haul';
import type { Context } from '../../../../../../assets/game/brain/behaviour';
import type { Gag } from '../../../../../../assets/game/events/game_events';
import { piece } from '../stage';

const context = (fields: Partial<Context> = {}): Context => ({
    actor: 'monkey',
    now: 0,
    ...fields,
});
const heavy = (
    id: number,
    area: number,
    x = 0,
    homeX = 0,
): ReturnType<typeof piece> => piece(id, x, { homeX, heavy: true, area });
const asking = (gag: string): Partial<Context> => ({
    trigger: { name: 'rebuild.requested', payload: { gag: gag as Gag } },
});

describe('the piece he keeps for last', () => {
    it('is the largest heavy one over the set size', () => {
        const loosePieces = [
            heavy(0, 40_000),
            heavy(1, 60_000),
            piece(2, 0, { area: 90_000 }),
            heavy(3, 50_000),
        ];

        expect(haulOf(context({ loosePieces }))).toEqual([loosePieces[1]]);
        expect(
            haulOf(context({ loosePieces: [heavy(0, 40_000)] })),
        ).toHaveLength(1);
    });

    it('is none without such a piece, or where nothing weighs', () => {
        expect(haulOf(context())).toEqual([]);
        expect(haulOf(context({ loosePieces: [heavy(0, 39_999)] }))).toEqual(
            [],
        );
        expect(
            haulOf(
                context({ loosePieces: [heavy(0, 60_000)], zeroGravity: true }),
            ),
        ).toEqual([]);
    });

    it('is worth a struggle from six pieces on', () => {
        expect(deservesStruggle(5)).toBe(false);
        expect(deservesStruggle(6)).toBe(true);
    });
});

describe('how he struggles', () => {
    const order = (away: number, seed?: number): string[] =>
        Array.from({ length: 7 }, (_, turn) =>
            gagFor(
                context({
                    ...(seed === undefined ? {} : { seed }),
                    starts: { 'monkey/rebuild': turn + 1 },
                }),
                heavy(1, 60_000, 500, 500 + away),
            ),
        );

    it('counts to three the first time, then takes turns', () => {
        expect(order(100, 0.2)).toEqual([
            'count',
            'drag',
            'count',
            'fail',
            'count',
            'drag',
            'fail',
        ]);
        expect(order(100)).toEqual(order(100, 0));
        expect(order(100, 0.7)).not.toEqual(order(100, 0.2));
    });

    it('drags it only when its home is neither right above nor far', () => {
        for (const away of [40, -40, 400, -400]) {
            expect(order(away)).toContain('drag');
        }
        for (const away of [0, 39, -39, 401, -401]) {
            expect(order(away)).toEqual([
                'count',
                'fail',
                'count',
                'fail',
                'count',
                'fail',
                'count',
            ]);
        }
    });

    it('is what the director asked for, wherever it lies', () => {
        const under = heavy(1, 60_000);

        expect(gagFor(context(asking('drag')), under)).toBe('drag');
        expect(gagFor(context(asking('fail')), under)).toBe('fail');
        expect(gagFor(context(asking('dance')), under)).toBe('count');
    });

    it('may say these lines', () => {
        expect(HAUL_LINES).toEqual(['heavy', 'onThree']);
    });
});

describe('struggling', () => {
    const board = heavy(9, 60_000);
    // What he asks, every request answered, and what he says.
    const play = (
        size: number,
        fields: Partial<Context> = {},
    ): { steps: unknown[]; said: unknown[][]; end: unknown } => {
        const say = vi.fn(() => true);
        const run = haul(
            { say, emit: vi.fn(), context: () => context(fields) },
            board,
            size,
        );
        const steps: unknown[] = [];
        let step = run.next();
        while (!step.done) {
            steps.push(step.value);
            step = run.next('done');
        }
        return { steps, said: say.mock.calls, end: step.value };
    };
    // Turn 1 of a board under its home is the failure.
    const second = { starts: { 'monkey/rebuild': 2 } };
    const lift = { type: 'carry', piece: 9, pace: 'run' };

    it.each([
        [6, 800, []],
        [14, 800, []],
        [15, 1400, [{ type: 'wait', ms: 700 }]],
    ])('counts to three, of %i pieces', (size, ms, pause) => {
        expect(play(size)).toEqual({
            steps: [
                {
                    type: 'strain',
                    piece: 9,
                    lifts: 2,
                    angle: 0.05,
                    ms,
                    pace: 'run',
                },
                ...pause,
                lift,
            ],
            said: [['onThree', undefined, { force: true }]],
            end: 'done',
        });
    });

    it.each([
        [6, 700, []],
        [15, 1300, [{ type: 'wait', ms: 500 }]],
    ])('heaves and fails, of %i pieces', (size, ms, pause) => {
        expect(play(size, second)).toEqual({
            steps: [
                {
                    type: 'strain',
                    piece: 9,
                    lifts: 1,
                    angle: 0.14,
                    ms,
                    pace: 'run',
                },
                ...pause,
                lift,
            ],
            said: [['heavy', undefined, { force: true }]],
            end: 'done',
        });
    });

    it('gives up, without the pause, when he could not even strain at it', () => {
        const run = haul(
            { say: () => true, emit: vi.fn(), context: () => context() },
            board,
            15,
        );
        run.next();

        expect(run.next('failed')).toEqual({ done: true, value: 'failed' });
    });

    it('drags it, and has it in his hands', () => {
        expect(play(6, asking('drag'))).toEqual({
            steps: [{ type: 'drag', piece: 9, pace: 'walk' }],
            said: [['heavy', undefined, { force: true }]],
            end: 'done',
        });
    });

    it('is in full when the director asked for it, however few they are', () => {
        expect(play(6, asking('count')).steps).toHaveLength(3);
    });
});
