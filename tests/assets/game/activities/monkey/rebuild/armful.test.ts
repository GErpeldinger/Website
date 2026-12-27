import { describe, expect, it } from 'vitest';
import {
    armful as number,
    deal,
} from '../../../../../../assets/game/activities/monkey/rebuild/armful';
import type { Offer } from '../../../../../../assets/game/activities/monkey/rebuild/show_number';
import type {
    Act,
    Context,
} from '../../../../../../assets/game/brain/behaviour';
import type { LoosePiece } from '../../../../../../assets/game/ports/monkey_pieces';
import { acting, knowing, play } from '../acting';
import { piece } from '../stage';
import { playing } from './playing';

const here = knowing({ monkeyX: 400, zeroGravity: false });
const light = (homeX: number, ...xs: number[]): LoosePiece[] =>
    xs.map((x, id) => piece(id, x, { homeX, light: true }));
// The pieces he would try are all that is loose.
const armful = (
    pieces: readonly LoosePiece[],
    context: Context,
): Offer | undefined => number(pieces, { ...context, loosePieces: pieces });
const scoop = { type: 'scoop', pieces: [0, 1, 2], pace: 'run' };
const sent = {
    type: 'send',
    pieces: [2, 1, 0],
    path: 'disc',
    gap: 100,
    held: true,
};
// He holds three, then `after` once they are dealt.
const dealing = (
    after: Partial<Context>,
    fields: Partial<Context> = {},
): Act => {
    const looks = [{ carrying: [0, 1, 2] }, after];
    return {
        ...acting(),
        context: () => knowing({ ...fields, ...looks.shift() }),
    };
};

describe('an armful', () => {
    it('is for three light pieces or more on one side, five at most', () => {
        // More of them, too far.
        const far = [-100, -110, -120, -130];
        expect(armful(light(0, 410, 420, ...far), here)).toBeUndefined();
        expect(
            armful([...light(0, 410, 420, ...far), piece(9, 430)], here),
        ).toBeUndefined();
        expect(
            armful(light(0, 410, 420, 430, ...far), here)?.pieces,
        ).toHaveLength(3);
        expect(
            armful(light(0, 460, 450, 440, 430, 420, 410), here)?.pieces.map(
                ({ id }) => id,
            ),
        ).toEqual([5, 4, 3, 2, 1]);
        expect(armful(light(0, 450, 500, 550, ...far), here)?.fit).toBeCloseTo(
            0.4,
        );
    });

    it('takes the last five in one trip, however few on his way and however far', () => {
        const ids = (...xs: number[]): number[] | undefined =>
            armful(light(0, ...xs), here)?.pieces.map(({ id }) => id);

        expect(ids(1400, 500)).toEqual([1, 0]);
        expect(ids(500, 1400, 390, 380, -900)).toEqual([2, 3, 4]);
        expect(ids(500, 600, -100, -110, -120)).toEqual([0, 1]);
        expect(ids(500, 600, -100, -110, -120, -130)).toBeUndefined();
        expect(ids(410)).toBeUndefined();
        expect(ids(410, 390)).toBeUndefined();
        // All that is left, 300 px away.
        expect(armful(light(0, 500, 700), here)?.fit).toBeCloseTo(0.5);
    });

    it('counts those he has already tried among what is left', () => {
        const [far, near, ...tried] = light(
            0,
            1400,
            500,
            -100,
            -110,
            -120,
            -130,
        );
        const pieces = far && near ? [far, near] : [];
        const left = (...others: LoosePiece[]): unknown =>
            number(pieces, { ...here, loosePieces: [...pieces, ...others] });

        expect(left(...tried)).toBeUndefined();
        expect(left(...tried.slice(1), piece(9, 0))).toBeDefined();
        expect(number(pieces, here)).toBeDefined();
    });

    it('is nothing where nothing weighs', () => {
        expect(
            armful(light(0, 410, 420, 430), { ...here, zeroGravity: true }),
        ).toBeUndefined();
    });

    it.each([
        ['left', 429],
        ['right', 430],
    ])(
        'scoops them up, turns to their home on the %s of the last one, and deals them out',
        (direction, homeX) => {
            expect(playing(number, light(homeX, 410, 420, 430))).toEqual([
                'armful',
                scoop,
                { type: 'face', direction },
                sent,
                3,
            ]);
        },
    );

    it('turns to the home of the last one, which leaves first', () => {
        const last = piece(2, 430, { homeX: 900, light: true });

        expect(playing(number, [...light(0, 410, 420), last])).toContainEqual({
            type: 'face',
            direction: 'right',
        });
    });

    it('is over when he got none', () => {
        expect(
            playing(number, light(0, 410, 420, 430), { failing: ['scoop'] }),
        ).toEqual(['armful', scoop, 0]);
    });
});

describe('dealing the stack in his hands', () => {
    it('gives back how many left', () => {
        expect(play(deal(dealing({})))).toEqual({ asked: [sent], end: 3 });
        expect(
            play(deal(dealing({ loosePieces: light(0, 410, 420) }))),
        ).toEqual({ asked: [sent], end: 1 });
        expect(play(deal(dealing({ carrying: [0] })))).toEqual({
            asked: [sent],
            end: 2,
        });
    });

    it('pushes them straight home where nothing weighs', () => {
        expect(play(deal(dealing({}, { zeroGravity: true })))).toEqual({
            asked: [{ ...sent, path: 'straight' }],
            end: 3,
        });
    });

    it('lets them fall when none could leave', () => {
        expect(play(deal(dealing({})), 'failed')).toEqual({
            asked: [sent, { type: 'drop' }],
            end: 0,
        });
    });
});
