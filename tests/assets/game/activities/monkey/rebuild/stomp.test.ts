import { describe, expect, it } from 'vitest';
import {
    crowd,
    stomp,
    stompCrowd,
} from '../../../../../../assets/game/activities/monkey/rebuild/stomp';
import type { Context } from '../../../../../../assets/game/brain/behaviour';
import { acting, knowing, play } from '../acting';
import { piece } from '../stage';

const context = (fields: Partial<Context> = {}): Context =>
    knowing({ monkeyX: 400, grounded: true, zeroGravity: false, ...fields });
const light = (...xs: number[]): ReturnType<typeof piece>[] =>
    xs.map((x, id) => piece(id, x, { light: true }));
const ids = (pieces: readonly { id: number }[]): number[] =>
    pieces.map(({ id }) => id);

describe('a crowd worth a stomp', () => {
    it('is four light pieces within 250 px of him, the nearest first', () => {
        expect(ids(crowd(light(150, 420, 650, 390), context()))).toEqual([
            3, 1, 0, 2,
        ]);
        expect(crowd(light(149, 420, 650, 390), context())).toEqual([]);
        expect(crowd(light(150, 420, 651, 390), context())).toEqual([]);
        expect(crowd(light(420, 650, 390), context())).toEqual([]);
    });

    it('has nothing heavier in it', () => {
        const pieces = [...light(390, 400, 410, 420), piece(9, 400)];

        expect(ids(crowd(pieces, context()))).toEqual([1, 0, 2, 3]);
        expect(crowd(pieces.slice(1), context())).toEqual([]);
    });

    it('is nine pieces at most', () => {
        const pieces = light(...Array.from({ length: 11 }, (_, i) => 400 + i));

        expect(ids(crowd(pieces, context()))).toEqual([
            0, 1, 2, 3, 4, 5, 6, 7, 8,
        ]);
    });

    it('needs his feet on the ground, and gravity', () => {
        const pieces = light(390, 400, 410, 420);

        expect(crowd(pieces, context({ grounded: false }))).toEqual([]);
        expect(crowd(pieces, context({ zeroGravity: true }))).toEqual([]);
    });

    it('is around the origin when it does not know where he stands', () => {
        const nowhere = knowing({ grounded: true });

        expect(crowd(light(0, 1, 2, 250), nowhere)).toHaveLength(4);
        expect(crowd(light(0, 1, 2, 251), nowhere)).toEqual([]);
    });
});

describe('a stomp', () => {
    it('jumps on the spot, then sends the crowd it finds as he lands, 60 ms apart', () => {
        const world = {
            ...context(),
            loosePieces: light(390, 400, 410, 420),
        };
        const steps = stomp(acting(world));

        expect(steps.next().value).toEqual({ type: 'jump', vx: 0, vy: -6 });
        world.loosePieces = light(390, 400, 410, 420, 430);
        expect(steps.next('done').value).toEqual({
            type: 'send',
            pieces: [1, 0, 2, 3, 4],
            path: 'arc',
            gap: 60,
        });
        expect(steps.next('done')).toEqual({ done: true, value: 5 });
    });

    it('sends nothing when he cannot jump', () => {
        expect(play(stomp(acting(context())), 'failed')).toEqual({
            asked: [{ type: 'jump', vx: 0, vy: -6 }],
            end: 0,
        });
    });

    it('counts none when none could leave', () => {
        const stomping = (...xs: number[]): unknown =>
            play(
                stomp(acting(context({ loosePieces: light(...xs) }))),
                'done',
                'failed',
            );

        expect(stomping()).toMatchObject({
            asked: [{ type: 'jump' }, { type: 'send', pieces: [] }],
            end: 0,
        });
        expect(stomping(390, 400, 410, 420)).toMatchObject({ end: 0 });
    });
});

describe('a stomp as a number of the show', () => {
    it('is about the crowd around him, better the larger it is', () => {
        const offer = stompCrowd(
            [...light(390, 400, 410), piece(9, 400), ...light(900)],
            context(),
        );
        expect(offer).toBeUndefined();

        const four = stompCrowd(light(390, 400, 410, 420), context());
        expect(four && ids(four.pieces)).toEqual([1, 0, 2, 3]);
        expect(four?.fit).toBeCloseTo(4 / 9);
        expect(four).toHaveProperty('run', stomp);
        expect(
            stompCrowd(
                light(...Array.from({ length: 11 }, () => 400)),
                context(),
            )?.fit,
        ).toBe(1);
    });
});
