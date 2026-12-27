import { describe, expect, it } from 'vitest';
import {
    deservesFinale,
    finaleFor,
    forgotten,
} from '../../../../../../assets/game/activities/monkey/rebuild/finale';
import type { Context } from '../../../../../../assets/game/brain/behaviour';
import type { Finale } from '../../../../../../assets/game/events/game_events';
import { piece, pieces } from '../stage';

const context = (fields: Partial<Context> = {}): Context => ({
    actor: 'monkey',
    now: 0,
    ...fields,
});

describe('how a rebuild ends', () => {
    it('is the frame the first time, then never the same twice running', () => {
        const order = (seed?: number): Finale[] =>
            Array.from({ length: 9 }, (_, turn) =>
                finaleFor(
                    context({
                        ...(seed === undefined ? {} : { seed }),
                        starts: { 'monkey/rebuild': turn + 1 },
                    }),
                ),
            );

        expect(order(0.3)).toEqual([
            'frame',
            'light',
            'letter',
            'bow',
            'frame',
            'light',
            'frame',
            'bow',
            'letter',
        ]);
        expect(order(0.8)).not.toEqual(order(0.3));
        expect(order()).toEqual(order(0));
        expect(finaleFor(context())).toBe('frame');
    });

    it('is what the director asked for, if there is such an ending', () => {
        const asked = (finale: string): Finale =>
            finaleFor(
                context({
                    trigger: {
                        name: 'rebuild.requested',
                        payload: { finale: finale as Finale },
                    },
                }),
            );

        expect(asked('bow')).toBe('bow');
        expect(asked('letter')).toBe('letter');
        expect(asked('dance')).toBe('frame');
    });

    it('is a show from six pieces on', () => {
        expect(deservesFinale(5)).toBe(false);
        expect(deservesFinale(6)).toBe(true);
    });
});

describe('the forgotten letter', () => {
    const light = (id: number, x: number): ReturnType<typeof piece> =>
        piece(id, x, { light: true });

    it('is the light piece the farthest from him, on either side', () => {
        const loosePieces = [
            light(0, 100),
            light(1, 700),
            piece(2, 950),
            light(3, 420),
        ];

        expect(
            forgotten('letter', context({ loosePieces, monkeyX: 390 })),
        ).toEqual([loosePieces[1]]);
        expect(
            forgotten('letter', context({ loosePieces, monkeyX: 410 })),
        ).toEqual([loosePieces[0]]);
        expect(forgotten('letter', context({ loosePieces }))).toEqual([
            loosePieces[1],
        ]);
    });

    it('is the nearest to where the board goes, while the board is out', () => {
        const board = piece(9, 0, { homeX: 650, heavy: true, area: 60_000 });
        const loosePieces = [
            light(0, 100),
            light(1, 700),
            light(3, 420),
            board,
        ];

        expect(
            forgotten('letter', context({ loosePieces, monkeyX: 690 })),
        ).toEqual([loosePieces[1]]);
    });

    it('is none for another ending, in zero gravity, or when no light piece is left', () => {
        const loosePieces = [light(0, 100)];

        expect(forgotten('bow', context({ loosePieces }))).toEqual([]);
        expect(forgotten(undefined, context({ loosePieces }))).toEqual([]);
        expect(
            forgotten('letter', context({ loosePieces, zeroGravity: true })),
        ).toEqual([]);
        expect(
            forgotten('letter', context({ loosePieces: pieces(1, 2) })),
        ).toEqual([]);
        expect(forgotten('letter', context())).toEqual([]);
    });
});
