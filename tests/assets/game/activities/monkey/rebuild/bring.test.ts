import { describe, expect, it } from 'vitest';
import {
    bring,
    deliver,
} from '../../../../../../assets/game/activities/monkey/rebuild/bring';
import type { Steps } from '../../../../../../assets/game/activities/monkey/rebuild/show_number';
import type { Act } from '../../../../../../assets/game/brain/behaviour';
import type { Outcome } from '../../../../../../assets/game/ports/motor';
import { piece } from '../stage';

// He stands 400 px from the letter's home.
const letter = piece(3, 90, { homeX: 500, light: true });
const act: Act = {
    say: () => true,
    emit: () => undefined,
    context: () => ({ actor: 'monkey', now: 0, monkeyX: 100 }),
};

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
const carry = { type: 'carry', piece: 3, pace: 'run' };
const place = { type: 'place', piece: 3, pace: 'run' };

describe('bringing a piece home', () => {
    it('throws it from where he took it, when he may', () => {
        expect(play(bring(act, letter, 'run', true))).toEqual([
            carry,
            { type: 'face', direction: 'right' },
            { type: 'send', pieces: [3], path: 'disc', gap: 0 },
            { type: 'wait', ms: 100 },
            1,
        ]);
    });

    it('carries it all the way when he may not', () => {
        expect(play(bring(act, letter, 'run', false))).toEqual([
            carry,
            place,
            1,
        ]);
    });

    it('stops at a piece he could not take', () => {
        expect(play(bring(act, letter, 'run', true), 'failed')).toEqual([
            carry,
            0,
        ]);
    });
});

describe('delivering what he holds', () => {
    it('walks a piece he knows nothing of home, at the pace asked', () => {
        expect(play(deliver(act, 3, 'walk'))).toEqual([
            { ...place, pace: 'walk' },
            1,
        ]);
    });

    it('lets fall one he could neither place nor throw', () => {
        expect(play(deliver(act, 3, 'run'), 'failed')).toEqual([
            place,
            { type: 'drop' },
            0,
        ]);
        expect(
            play(deliver(act, 3, 'run', letter), 'done', 'failed').slice(-2),
        ).toEqual([{ type: 'drop' }, 0]);
    });
});
