import { describe, expect, it } from 'vitest';
import { crooked } from '../../../../../../assets/game/activities/monkey/rebuild/crooked';
import type { LoosePiece } from '../../../../../../assets/game/ports/monkey_pieces';
import { piece } from '../stage';
import { playing } from './playing';

const light = (id: number, homeX: number, letter = true): LoosePiece =>
    piece(id, 400, { homeX, letter, light: true });
const slapping = [
    { type: 'wait', ms: 200 },
    { type: 'jump', vx: 0, vy: -7, top: true },
];

describe('the crooked letter', () => {
    it('is the one that belongs nearest to him: he runs up to it and slaps it straight', () => {
        expect(
            playing(crooked, [light(1, 900), light(2, 250), light(3, 560)]),
        ).toEqual([
            'armful',
            { type: 'scoop', pieces: [1, 2, 3], pace: 'run' },
            { type: 'face', direction: 'right' },
            {
                type: 'send',
                pieces: [3, 1],
                path: 'disc',
                gap: 100,
                held: true,
            },
            { type: 'misplace', pieces: [2], how: 'crooked', gap: 0 },
            { type: 'face', direction: 'left' },
            'crooked!',
            { type: 'wait', ms: 250 },
            { type: 'go', to: { x: 250 }, pace: 'run', through: true },
            ...slapping,
            { type: 'send', pieces: [2], path: 'arc', gap: 0 },
            { type: 'pose', pose: 'swat', ms: 200 },
            3,
        ]);
    });

    it('is slapped from a distance when it belongs far', () => {
        const run = (homeX: number): unknown[] | undefined =>
            playing(crooked, [light(1, homeX), light(2, homeX)])?.slice(5, 9);

        expect(run(1000)).toEqual([
            { type: 'face', direction: 'right' },
            'crooked!',
            { type: 'wait', ms: 250 },
            { type: 'go', to: { x: 600 }, pace: 'run', through: true },
        ]);
        expect(run(100)).toContainEqual({
            type: 'go',
            to: { x: 200 },
            pace: 'run',
            through: true,
        });
        // Right over him.
        expect(run(400)).toContainEqual({
            type: 'face',
            direction: 'right',
        });
    });

    it('is a letter if he has one, or another light piece', () => {
        const tilted = (...pieces: LoosePiece[]): unknown =>
            playing(crooked, pieces)?.[4];

        expect(tilted(light(1, 410, false), light(2, 900))).toMatchObject({
            pieces: [2],
        });
        expect(tilted(light(1, 900), light(2, 410, false))).toMatchObject({
            pieces: [1],
        });
        expect(
            tilted(light(1, 900, false), light(2, 410, false)),
        ).toMatchObject({ pieces: [2] });
        // The nearest on either side.
        expect(tilted(light(1, 100), light(2, 500))).toMatchObject({
            pieces: [2],
        });
    });

    it('is no dot, which looks the same however it leans', () => {
        const dot = { ...light(1, 410, false), round: true };

        expect(
            playing(crooked, [dot, light(2, 900, false)])?.[4],
        ).toMatchObject({ pieces: [2] });
        // Two of them go home as in any armful.
        const dealt = playing(crooked, [dot, { ...dot, id: 2 }]);
        expect(dealt).toHaveLength(5);
        expect(dealt?.at(-1)).toBe(2);
    });

    it('goes straight home with the others once nothing weighs', () => {
        const three = [light(1, 900), light(2, 250), light(3, 560)];
        const straight = {
            type: 'send',
            path: 'straight',
            gap: 100,
            held: true,
        };

        expect(
            playing(crooked, three, { weightless: 'scoop' })?.slice(3),
        ).toEqual([{ ...straight, pieces: [3, 2, 1] }, 3]);
        expect(
            playing(crooked, three, { weightless: 'send' })?.slice(4),
        ).toEqual([{ ...straight, pieces: [2] }, 3]);
    });

    it('is none when he could take nothing', () => {
        expect(
            playing(crooked, [light(1, 900), light(2, 250), light(3, 560)], {
                failing: ['scoop'],
            }),
        ).toEqual([
            'armful',
            { type: 'scoop', pieces: [1, 2, 3], pace: 'run' },
            0,
        ]);
    });

    it('is let be when it did not get there', () => {
        const steps = playing(crooked, [light(1, 900), light(2, 410)], {
            failing: ['misplace'],
        });

        expect(steps?.at(-2)).toMatchObject({ type: 'misplace' });
        expect(steps?.at(-1)).toBe(1);
    });
});
