import { describe, expect, it, vi } from 'vitest';
import {
    armful,
    deal,
} from '../../../../../../assets/game/activities/monkey/rebuild/armful';
import type { Steps } from '../../../../../../assets/game/activities/monkey/rebuild/show_number';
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
    const contexts = [{}, { carrying: [0, 1, 2] }];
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
        expect(armful(light(0, 410, 420), here)).toBeUndefined();
        expect(
            armful([...light(0, 410, 420), piece(9, 430)], here),
        ).toBeUndefined();
        expect(
            armful(light(0, 460, 450, 440, 430, 420, 410), here)?.pieces.map(
                ({ id }) => id,
            ),
        ).toEqual([5, 4, 3, 2, 1]);
        expect(armful(light(0, 450, 500, 550), here)?.fit).toBeCloseTo(0.4);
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
