import { describe, expect, it } from 'vitest';
import { kickRun } from '../../../../../../assets/game/activities/monkey/rebuild/kick_run';
import type { Context } from '../../../../../../assets/game/brain/behaviour';
import type { LoosePiece } from '../../../../../../assets/game/ports/monkey_pieces';
import type { Outcome } from '../../../../../../assets/game/ports/motor';
import { piece } from '../stage';

const here: Context = {
    actor: 'monkey',
    now: 0,
    monkeyX: 400,
    zeroGravity: false,
};
const floor = (...xs: number[]): LoosePiece[] =>
    xs.map((x, id) => piece(id, x, { light: true, onFloor: true }));

describe('a kick run', () => {
    it('is for three light pieces on the floor, on one side, the nearest first', () => {
        expect(
            kickRun(floor(700, 600, 500, 800), here)?.pieces.map(
                ({ id }) => id,
            ),
        ).toEqual([2, 1, 0]);
        expect(kickRun(floor(500, 600, 300), here)).toBeUndefined();
        expect(
            kickRun(
                [...floor(500, 600), piece(9, 550, { onFloor: true })],
                here,
            ),
        ).toBeUndefined();
        expect(
            kickRun([...floor(500, 600), piece(9, 550, { light: true })], here),
        ).toBeUndefined();
    });

    it('is nothing where nothing weighs', () => {
        expect(
            kickRun(floor(500, 600, 700), { ...here, zeroGravity: true }),
        ).toBeUndefined();
    });

    it.each<[Outcome, number[], number]>([
        ['done', [], 3],
        // No room in the air for the last one.
        ['done', [700], 2],
        ['failed', [500, 600, 700], 0],
    ])(
        'boots them home on the run (%s, %j left: %d)',
        (outcome, left, count) => {
            const pieces = floor(500, 600, 700);
            const steps = kickRun(pieces, here)?.run({
                say: () => true,
                emit: () => undefined,
                context: () => ({
                    ...here,
                    loosePieces: pieces.filter(({ x }) => left.includes(x)),
                }),
            });

            expect(steps?.next('done').value).toEqual({
                type: 'kick',
                pieces: [0, 1, 2],
                path: 'arc',
                pace: 'run',
            });
            expect(steps?.next(outcome)).toEqual({ done: true, value: count });
        },
    );
});
