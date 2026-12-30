import { describe, expect, it } from 'vitest';
import { topple } from '../../../../../../assets/game/activities/monkey/rebuild/topple';
import type { LoosePiece } from '../../../../../../assets/game/ports/monkey_pieces';
import { piece } from '../stage';
import { playing } from './playing';

const light = (id: number, x: number, homeX = 900): LoosePiece =>
    piece(id, x, { homeX, light: true });
const three = [light(1, 400), light(2, 400), light(3, 400)];
const collapsing = [
    'armful',
    { type: 'scoop', pieces: [1, 2, 3], pace: 'run' },
    { type: 'face', direction: 'right' },
    { type: 'topple', ms: 250 },
    'topple!',
    { type: 'wait', ms: 400 },
];

describe('the stack that topples', () => {
    it('comes down on him, and he picks it up from one end to the other', () => {
        expect(
            playing(topple, three, {
                fallen: [light(1, 370, 100), light(2, 460), light(3, 320)],
            }),
        ).toEqual([
            ...collapsing,
            { type: 'scoop', pieces: [3, 1, 2], pace: 'run' },
            { type: 'face', direction: 'right' },
            {
                type: 'send',
                pieces: [2, 1, 3],
                path: 'disc',
                gap: 100,
                held: true,
            },
            3,
        ]);
    });

    it('leaves what rolled off, and what was not his', () => {
        const steps = playing(topple, three, {
            fallen: [
                light(1, 510),
                light(2, 511),
                light(3, 290),
                light(8, 400),
            ],
        });

        expect(steps?.[6]).toMatchObject({ pieces: [3, 1] });
        expect(steps?.at(-1)).toBe(2);
    });

    it('comes down as far from him as it was high: further when he is bigger', () => {
        const steps = playing(topple, three, {
            fallen: [light(1, 565), light(2, 566), light(3, 235)],
            monkeyScale: 1.5,
        });

        expect(steps?.[6]).toMatchObject({ pieces: [3, 1] });
    });

    it('does not come down where nothing weighs: it goes straight home', () => {
        expect(
            playing(topple, three, { weightless: 'scoop' })?.slice(3),
        ).toEqual([
            {
                type: 'send',
                pieces: [3, 2, 1],
                path: 'straight',
                gap: 100,
                held: true,
            },
            3,
        ]);
    });

    it('is over when he can pick none of it up', () => {
        const steps = playing(topple, three, {
            fallen: [],
        });

        expect(steps?.slice(6)).toEqual([
            { type: 'scoop', pieces: [], pace: 'run' },
            0,
        ]);
    });

    it('is for a stack, not for one piece', () => {
        expect(playing(topple, three.slice(1))).toBeDefined();
        expect(playing(topple, three.slice(2))).toBeUndefined();
    });
});
