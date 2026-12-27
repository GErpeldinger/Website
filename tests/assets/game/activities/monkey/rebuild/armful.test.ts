import { describe, expect, it, vi } from 'vitest';
import {
    armful as number,
    deal,
} from '../../../../../../assets/game/activities/monkey/rebuild/armful';
import type {
    Offer,
    Steps,
} from '../../../../../../assets/game/activities/monkey/rebuild/show_number';
import type {
    Act,
    Context,
} from '../../../../../../assets/game/brain/behaviour';
import type { LoosePiece } from '../../../../../../assets/game/ports/monkey_pieces';
import type { Outcome } from '../../../../../../assets/game/ports/motor';
import { piece } from '../stage';

const here: Context = {
    actor: 'monkey',
    now: 0,
    monkeyX: 400,
    zeroGravity: false,
};
const light = (homeX: number, ...xs: number[]): LoosePiece[] =>
    xs.map((x, id) => piece(id, x, { homeX, light: true }));
// The pieces he would try are all that is loose.
const armful = (
    pieces: readonly LoosePiece[],
    context: Context,
): Offer | undefined => number(pieces, { ...context, loosePieces: pieces });
const say = vi.fn(() => true);
const acting = (fields: Partial<Context>): Act => ({
    say,
    emit: vi.fn(),
    context: () => ({ ...here, ...fields }),
});

// Everything asked of him, with how each request ended; the last entry is what it gave back.
const play = (steps: Steps<number>, ...outcomes: Outcome[]): unknown[] => {
    const asked: unknown[] = [];
    let step = steps.next('done');
    while (step.done !== true) {
        asked.push(step.value);
        step = steps.next(outcomes.shift() ?? 'done');
    }
    return [...asked, step.value];
};
const sent = {
    type: 'send',
    pieces: [2, 1, 0],
    path: 'disc',
    gap: 100,
    held: true,
};
// He stands there, and has them all before he deals them.
const scooping = (fields: Partial<Context>): Act => {
    const held = { carrying: [0, 1, 2] };
    const contexts = [{}, held, held];
    return {
        say,
        emit: vi.fn(),
        context: () => ({ ...here, ...fields, ...contexts.shift() }),
    };
};
// He holds three, then `after` once they are dealt.
const dealing = (
    after: Partial<Context>,
    fields: Partial<Context> = {},
): Act => {
    const contexts = [{ carrying: [0, 1, 2] }, after];
    return {
        say,
        emit: vi.fn(),
        context: () => ({ ...here, ...fields, ...contexts.shift() }),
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
        ['left', 480],
        ['right', 481],
    ])(
        'scoops them up, turns to their home on the %s and deals them out',
        (direction, homeX) => {
            const offer = armful(light(homeX, 410, 420, 430), here);

            expect(
                offer && play(offer.run(scooping({ monkeyX: 481 }))),
            ).toEqual([
                { type: 'scoop', pieces: [0, 1, 2], pace: 'run' },
                { type: 'face', direction },
                sent,
                3,
            ]);
            expect(say).toHaveBeenLastCalledWith('armful');
        },
    );

    it('turns to the home of the last one, which leaves first', () => {
        const [first, second, last] = light(0, 410, 420, 430);
        const offer =
            first && second && last
                ? armful([first, second, { ...last, homeX: 900 }], here)
                : undefined;

        expect(
            offer && play(offer.run(acting({ monkeyX: 430 }))),
        ).toContainEqual({ type: 'face', direction: 'right' });
    });

    it('is over when he got none', () => {
        const offer = armful(light(0, 410, 420, 430), here);

        expect(offer && play(offer.run(acting({})), 'failed')).toEqual([
            { type: 'scoop', pieces: [0, 1, 2], pace: 'run' },
            0,
        ]);
    });
});

describe('dealing the stack in his hands', () => {
    it('gives back how many left', () => {
        expect(play(deal(dealing({})))).toEqual([sent, 3]);
        expect(
            play(deal(dealing({ loosePieces: light(0, 410, 420) }))),
        ).toEqual([sent, 1]);
        expect(play(deal(dealing({ carrying: [0] })))).toEqual([sent, 2]);
    });

    it('pushes them straight home where nothing weighs', () => {
        expect(play(deal(dealing({}, { zeroGravity: true })))).toEqual([
            { ...sent, path: 'straight' },
            3,
        ]);
    });

    it('lets them fall when none could leave', () => {
        expect(play(deal(dealing({})), 'failed')).toEqual([
            sent,
            { type: 'drop' },
            0,
        ]);
    });
});
