import { describe, expect, it } from 'vitest';
import { whistle } from '../../../../../../assets/game/activities/monkey/rebuild/whistle';
import type { LoosePiece } from '../../../../../../assets/game/ports/monkey_pieces';
import { knowing } from '../acting';
import { piece } from '../stage';
import { playing } from './playing';

const letters = (...ids: number[]): LoosePiece[] =>
    ids.map((id) => piece(id, 100 * id, { letter: true, light: true }));
const eight = letters(9, 3, 1, 2, 4, 5, 6, 7);
const inOrder = [1, 2, 3, 4, 5, 6, 7, 9];
const calling = [
    'whistle!',
    { type: 'pose', pose: 'whistle', ms: 600 },
    { type: 'send', pieces: inOrder, path: 'hop', gap: 70 },
];

describe('the whistle', () => {
    it('has the letters hop home in the order they are read', () => {
        expect(playing(whistle, [piece(0, 50), ...eight])).toEqual([
            ...calling,
            8,
        ]);
    });

    it('is about every loose letter, wherever it lies', () => {
        const context = knowing({ grounded: true, zeroGravity: false });
        const offer = whistle(
            [piece(0, 50, { light: true }), ...eight],
            context,
        );

        expect(offer?.pieces.map(({ id }) => id)).toEqual(inOrder);
        expect(offer?.fit).toBe(1);
        expect(whistle(eight.slice(1), context)).toBeUndefined();
        expect(
            whistle(
                [piece(0, 50, { light: true }), ...eight.slice(1)],
                context,
            ),
        ).toBeUndefined();
        expect(whistle(eight, { ...context, grounded: false })).toBeUndefined();
        expect(
            whistle(eight, { ...context, zeroGravity: true }),
        ).toBeUndefined();
    });

    it('is heard by the two pieces of an i, in their place among the letters', () => {
        const [stem, dot] = [
            piece(8, 800, { light: true, ofName: true }),
            piece(10, 1000, { light: true, ofName: true, round: true }),
        ];

        expect(playing(whistle, [dot, ...eight, stem])?.at(-2)).toMatchObject({
            pieces: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        });
    });

    it('waits for eight that lie still, then calls those that do not too', () => {
        const falling = piece(8, 800, {
            letter: true,
            light: true,
            calm: false,
        });

        expect(playing(whistle, [...eight.slice(1), falling])).toBeUndefined();
        expect(playing(whistle, [...eight, falling])?.at(-1)).toBe(9);
    });

    it('is only heard by those that still lie there', () => {
        expect(playing(whistle, eight, { caught: [3, 9] })?.slice(-2)).toEqual([
            {
                type: 'send',
                pieces: [1, 2, 4, 5, 6, 7],
                path: 'hop',
                gap: 70,
            },
            6,
        ]);
    });

    it('has them fly straight home when gravity goes off as he whistles', () => {
        expect(playing(whistle, eight, { weightless: 'pose' })?.[2]).toEqual({
            type: 'send',
            pieces: inOrder,
            path: 'straight',
            gap: 70,
        });
    });

    it('counts none when none could leave', () => {
        expect(playing(whistle, eight, { failing: ['send'] })).toEqual([
            ...calling,
            0,
        ]);
    });
});
