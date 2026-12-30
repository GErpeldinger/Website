import { describe, expect, it } from 'vitest';
import {
    pairOf,
    typo,
} from '../../../../../../assets/game/activities/monkey/rebuild/typo';
import type { LoosePiece } from '../../../../../../assets/game/ports/monkey_pieces';
import { piece } from '../stage';
import { playing } from './playing';

const letter = (id: number, x: number, homeX: number, area = id): LoosePiece =>
    piece(id, x, { homeX, area, letter: true, light: true });
const ids = (...pieces: LoosePiece[]): number[] =>
    pairOf(pieces).map(({ id }) => id);

describe('the letters to swap', () => {
    it('are the two closest in the name, in order, wherever they lie', () => {
        expect(
            ids(letter(9, 0, 0), letter(4, 10, 0), letter(2, 20, 0)),
        ).toEqual([2, 4]);
        expect(
            ids(letter(9, 0, 0), letter(1, 10, 0), letter(7, 20, 0)),
        ).toEqual([7, 9]);
    });

    it('do not look alike', () => {
        const l = letter(3, 0, 0, 100);

        expect(ids(l, letter(4, 0, 0, 102), letter(8, 0, 0, 150))).toEqual([
            4, 8,
        ]);
        expect(ids(l, letter(4, 0, 0, 98))).toEqual([]);
        expect(ids(l, letter(4, 0, 0, 97))).toEqual([3, 4]);
        expect(ids(letter(3, 0, 0, 97), letter(4, 0, 0, 100))).toEqual([3, 4]);
        expect(ids(l, letter(4, 0, 0, 103))).toEqual([3, 4]);
    });

    it('are both of the name, or neither', () => {
        const ofName = (id: number): LoosePiece => ({
            ...letter(id, 0, 0),
            ofName: true,
        });

        expect(ids(ofName(2), letter(3, 0, 0), letter(7, 0, 0))).toEqual([
            3, 7,
        ]);
        expect(ids(ofName(1), ofName(3), letter(4, 0, 0))).toEqual([1, 3]);
        expect(ids(ofName(2), letter(3, 0, 0))).toEqual([]);
    });

    it('are letters, not the stem or the dot of an i', () => {
        const stem = piece(2, 0, { area: 50, ofName: true });
        expect(ids({ ...letter(1, 0, 0), ofName: true }, stem)).toEqual([]);
        expect(ids(letter(1, 0, 0), piece(2, 0, { area: 50 }))).toEqual([]);
        expect(ids()).toEqual([]);
    });
});

describe('the typo', () => {
    // They lie together, where he picks them up.
    const at = (x: number): LoosePiece[] => [
        letter(1, x, 100),
        letter(2, x, 200),
        letter(7, x, 700),
    ];
    const three = at(400);
    const placing = { type: 'misplace', pieces: [1, 2], how: 'swapped' };

    it('deals the others, swaps two, steps back, sees it, and puts them right', () => {
        expect(playing(typo, three)).toEqual([
            'armful',
            { type: 'scoop', pieces: [1, 2, 7], pace: 'run' },
            { type: 'face', direction: 'right' },
            { type: 'send', pieces: [7], path: 'disc', gap: 100, held: true },
            { ...placing, gap: 100 },
            { type: 'go', to: { x: 440 }, through: true },
            { type: 'face', direction: 'left' },
            'typo!',
            { type: 'wait', ms: 700 },
            { type: 'send', pieces: [1, 2], path: 'arc', gap: 0 },
            { type: 'pose', pose: 'swat', ms: 200 },
            3,
        ]);
    });

    it('has nothing else to deal when he took no other', () => {
        expect(playing(typo, three.slice(0, 2))?.slice(3, 5)).toEqual([
            { ...placing, gap: 100 },
            { type: 'go', to: { x: 440 }, through: true },
        ]);
    });

    it('steps back from the letters, wherever they belong', () => {
        // Between the two of them.
        expect(playing(typo, at(150))).toEqual(
            expect.arrayContaining([
                { type: 'go', to: { x: 110 }, through: true },
                { type: 'face', direction: 'right' },
            ]),
        );
        expect(playing(typo, at(151))).toContainEqual({
            type: 'go',
            to: { x: 191 },
            through: true,
        });
    });

    it('is not made once nothing weighs: they go straight home', () => {
        const straight = {
            type: 'send',
            path: 'straight',
            gap: 100,
            held: true,
        };

        expect(playing(typo, three, { weightless: 'scoop' })?.slice(3)).toEqual(
            [{ ...straight, pieces: [7, 2, 1] }, 3],
        );
        expect(playing(typo, three, { weightless: 'send' })?.slice(4)).toEqual([
            { ...straight, pieces: [2, 1] },
            3,
        ]);
    });

    it('says nothing of two that did not get there', () => {
        const steps = playing(typo, three, { failing: ['misplace'] });

        expect(steps?.at(-2)).toEqual({ ...placing, gap: 100 });
        // They are in his hands still.
        expect(steps?.at(-1)).toBe(1);
    });

    it('needs two letters that differ, light enough to scoop', () => {
        const [first, second] = three;

        expect(first && second && playing(typo, [first, second])).toBeDefined();
        expect(
            first && playing(typo, [first, piece(2, 420, { light: true })]),
        ).toBeUndefined();
    });
});
