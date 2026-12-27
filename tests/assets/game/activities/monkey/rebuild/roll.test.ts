import { describe, expect, it, vi } from 'vitest';
import { rollHome } from '../../../../../../assets/game/activities/monkey/rebuild/roll';
import type { Context } from '../../../../../../assets/game/brain/behaviour';
import type { LoosePiece } from '../../../../../../assets/game/ports/monkey_pieces';
import type { Outcome } from '../../../../../../assets/game/ports/motor';
import { piece } from '../stage';

const context = (monkeyX?: number, zeroGravity = false): Context => ({
    actor: 'monkey',
    now: 0,
    zeroGravity,
    ...(monkeyX === undefined ? {} : { monkeyX }),
});
const wheel = (homeX: number, over: Partial<LoosePiece> = {}): LoosePiece =>
    piece(4, 500, { homeX, round: true, onFloor: true, ...over });
const say = vi.fn(() => true);

// What he is asked, and what the number gives back. A walk takes him there; `meanwhile` is how the
// piece is by then.
const play = (
    homeX: number,
    monkeyX: number | undefined,
    {
        outcomes = [],
        meanwhile = wheel(homeX),
    }: { outcomes?: Outcome[]; meanwhile?: LoosePiece } = {},
): unknown[] => {
    let now: Context = {
        ...context(monkeyX),
        loosePieces: [piece(1, 500), wheel(homeX)],
    };
    const steps = rollHome([wheel(homeX)], now)?.run({
        say,
        emit: vi.fn(),
        context: () => now,
    });
    const asked: unknown[] = [];
    let step = steps?.next('done');
    while (step?.done === false) {
        const { value } = step;
        asked.push(value);
        const outcome = outcomes.shift() ?? 'done';
        if (value.type === 'walk' && outcome === 'done') {
            now = {
                ...now,
                monkeyX: value.x,
                loosePieces: [piece(1, 500), meanwhile],
            };
        }
        step = steps?.next(outcome);
    }
    return [...asked, step?.value];
};
const walk = (x: number): unknown => ({
    type: 'walk',
    x,
    pace: 'run',
    through: true,
});
const kick = { type: 'kick', pieces: [4], path: 'roll', pace: 'run' };

describe('the photo’s roll', () => {
    it('is for the round piece, on the floor, 120 px from home or more', () => {
        const fits = (one: LoosePiece): boolean =>
            rollHome([piece(1, 500), one], context(400)) !== undefined;

        expect(fits(wheel(620))).toBe(true);
        expect(fits(wheel(380))).toBe(true);
        expect(fits(wheel(619))).toBe(false);
        expect(fits(wheel(800, { round: false }))).toBe(false);
        expect(fits(wheel(800, { onFloor: false }))).toBe(false);
        expect(rollHome([wheel(800)], context(400, true))).toBeUndefined();
    });

    it('fits better the closer it is', () => {
        const fit = (monkeyX: number): number =>
            rollHome([wheel(800)], context(monkeyX))?.fit ?? 0;

        expect(rollHome([wheel(800)], context(400))?.pieces).toEqual([
            wheel(800),
        ]);
        expect(fit(450)).toBeGreaterThan(fit(100));
    });

    it('is kicked from the side away from its home', () => {
        expect(play(800, 410)).toEqual([kick, 1]);
        expect(play(200, 590)).toEqual([kick, 1]);
        expect(say).toHaveBeenLastCalledWith('roll');
    });

    it('has him run round it first when he is on the wrong side, or over it', () => {
        expect(play(800, 600)).toEqual([walk(410), kick, 1]);
        expect(play(800, 500)).toEqual([walk(410), kick, 1]);
        expect(play(200, 400)).toEqual([walk(590), kick, 1]);
        expect(play(200, undefined)).toEqual([walk(590), kick, 1]);
    });

    it('is over when he cannot get behind it, or finds it gone', () => {
        expect(play(800, 600, { outcomes: ['failed'] })).toEqual([
            walk(410),
            0,
        ]);
        expect(play(800, 410, { outcomes: ['failed'] })).toEqual([kick, 0]);
    });

    it('is given up when the piece is not as it was once he is there', () => {
        const then = (meanwhile: LoosePiece): unknown[] =>
            play(800, 600, { meanwhile });

        // A bomb on the way: blown past him, up on others, or in someone's hands.
        expect(then(wheel(800, { x: 300 }))).toEqual([walk(410), 0]);
        expect(then(wheel(800, { onFloor: false }))).toEqual([walk(410), 0]);
        expect(then(piece(5, 500, { homeX: 800, onFloor: true }))).toEqual([
            walk(410),
            0,
        ]);
        expect(then(wheel(800, { x: 520 }))).toEqual([walk(410), kick, 1]);
    });
});
