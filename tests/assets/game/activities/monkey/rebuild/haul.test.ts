import { describe, expect, it } from 'vitest';
import {
    deservesStruggle,
    gagFor,
    haul,
    HAUL_LINES,
    haulOf,
} from '../../../../../../assets/game/activities/monkey/rebuild/haul';
import type { Context } from '../../../../../../assets/game/brain/behaviour';
import type { Gag } from '../../../../../../assets/game/events/game_events';
import { acting, knowing, play } from '../acting';
import { piece } from '../stage';

const heavy = (
    id: number,
    area: number,
    x = 0,
    homeX = 0,
): ReturnType<typeof piece> =>
    piece(id, x, { homeX, heavy: true, area, onFloor: true });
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

        expect(haulOf(knowing({ loosePieces }))).toEqual([loosePieces[1]]);
        expect(
            haulOf(knowing({ loosePieces: [heavy(0, 40_000)] })),
        ).toHaveLength(1);
    });

    it('is none without such a piece, or where nothing weighs', () => {
        expect(haulOf(knowing())).toEqual([]);
        expect(haulOf(knowing({ loosePieces: [heavy(0, 39_999)] }))).toEqual(
            [],
        );
        expect(
            haulOf(
                knowing({ loosePieces: [heavy(0, 60_000)], zeroGravity: true }),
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
                knowing({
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

        expect(gagFor(knowing(asking('drag')), under)).toBe('drag');
        expect(gagFor(knowing(asking('fail')), under)).toBe('fail');
        expect(gagFor(knowing(asking('dance')), under)).toBe('count');
    });

    it('may say these lines', () => {
        expect(HAUL_LINES).toEqual(['heavy', 'onThree']);
    });
});

describe('struggling', () => {
    const board = heavy(9, 60_000);
    // What he asks, every request answered, and what he says.
    const struggle = (
        size: number,
        fields: Partial<Context> = {},
    ): { asked: unknown[]; said: unknown[][]; end: unknown } => {
        const act = acting(fields);
        const played = play(haul(act, board, size));
        return { ...played, said: act.say.mock.calls };
    };
    // Turn 1 of a board under its home is the failure.
    const second = { starts: { 'monkey/rebuild': 2 } };
    const lift = { type: 'carry', piece: 9, pace: 'run' };

    it.each([
        [6, 800, []],
        [14, 800, []],
        [15, 1400, [{ type: 'wait', ms: 700 }]],
    ])('counts to three, of %i pieces', (size, ms, pause) => {
        expect(struggle(size)).toEqual({
            asked: [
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
        expect(struggle(size, second)).toEqual({
            asked: [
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

    it('only carries one that hangs off the floor, with no word, whatever is asked', () => {
        const act = acting(asking('drag'));
        const hung = { ...board, onFloor: false };

        expect(play(haul(act, hung, 15))).toEqual({
            asked: [lift],
            end: 'done',
        });
        expect(act.say).not.toHaveBeenCalled();
    });

    it('gives up, without the pause, when he could not even strain at it', () => {
        expect(play(haul(acting(), board, 15), 'failed')).toMatchObject({
            asked: [{ type: 'strain' }],
            end: 'failed',
        });
    });

    it('drags it, and has it in his hands', () => {
        expect(struggle(6, asking('drag'))).toEqual({
            asked: [{ type: 'drag', piece: 9, pace: 'walk' }],
            said: [['heavy', undefined, { force: true }]],
            end: 'done',
        });
    });

    it('is in full when the director asked for it, however few they are', () => {
        expect(struggle(6, asking('count')).asked).toHaveLength(3);
    });
});
