import { describe, expect, it, vi } from 'vitest';
import { rushHome } from '../../../../../../assets/game/activities/monkey/rebuild/rush';
import type {
    Act,
    Context,
} from '../../../../../../assets/game/brain/behaviour';
import { CutShort } from '../../../../../../assets/game/brain/cut_short';
import type { Outcome } from '../../../../../../assets/game/ports/motor';
import { piece } from '../stage';

type Fields = { -readonly [Key in keyof Context]?: Context[Key] };

const letter = (id: number, x: number): ReturnType<typeof piece> =>
    piece(id, x, { light: true });
const board = piece(9, 300, { homeX: 100, heavy: true, area: 50_000 });

// The rush, answered by hand: `next` says what changed meanwhile and how the last request ended.
const script = (
    fields: Fields,
): {
    first: unknown;
    next: (changed?: Fields, outcome?: Outcome) => unknown;
    cut: () => unknown;
    say: ReturnType<typeof vi.fn>;
} => {
    const now: Fields = {
        actor: 'monkey',
        now: 0,
        monkeyX: 500,
        grounded: true,
        zeroGravity: false,
        reducedMotion: false,
        ...fields,
    };
    const say = vi.fn();
    const act: Act = {
        say,
        emit: vi.fn(),
        context: () => ({ ...now }) as Context,
    };
    const steps = rushHome(act);
    const shown = ({ done, value }: IteratorResult<unknown>): unknown =>
        done === true ? 'end' : value;
    return {
        first: shown(steps.next()),
        next: (changed = {}, outcome = 'done'): unknown => {
            Object.assign(now, changed);
            return shown(steps.next(outcome));
        },
        cut: () => shown(steps.throw(new CutShort())),
        say,
    };
};

describe('what is left of a rebuild, in a rush', () => {
    it('ends at once when nothing lies about', () => {
        expect(script({}).first).toBe('end');
        expect(script({ loosePieces: [] }).first).toBe('end');
    });

    it('is one stomp for every light piece of the page, the nearest first', () => {
        const run = script({
            loosePieces: [letter(1, 5), letter(2, 560), piece(3, 500)],
        });
        expect(run.first).toEqual({ type: 'jump', vx: 0, vy: -6 });

        // One more fell while he was in the air.
        expect(
            run.next({
                loosePieces: [
                    letter(1, 5),
                    letter(2, 560),
                    piece(3, 500),
                    letter(4, 450),
                ],
            }),
        ).toEqual({ type: 'send', pieces: [4, 2, 1], path: 'arc', gap: 40 });
    });

    it('comes down first when the press finds him in the air', () => {
        const run = script({ loosePieces: [letter(1, 5)], grounded: false });
        expect(run.first).toEqual({ type: 'wait', ms: 50 });
        expect(run.next()).toEqual({ type: 'wait', ms: 50 });

        expect(run.next({ grounded: true })).toMatchObject({ type: 'jump' });
    });

    it('waits 2 s at most to come down', () => {
        const run = script({ loosePieces: [letter(1, 5)], grounded: false });

        for (let look = 1; look < 40; look++) {
            expect(run.next()).toMatchObject({ type: 'wait' });
        }
        expect(run.next()).toMatchObject({ type: 'jump' });
    });

    it('does not wait to come down once nothing weighs', () => {
        const run = script({
            loosePieces: [letter(1, 5)],
            grounded: false,
            zeroGravity: true,
        });

        expect(run.first).toMatchObject({ type: 'pose' });
        const lifted = script({ loosePieces: [letter(1, 5)], grounded: false });
        expect(lifted.next({ zeroGravity: true })).toMatchObject({
            type: 'pose',
        });
    });

    it('goes on without the letters when the jump fails, then tries them once more', () => {
        const run = script({ loosePieces: [letter(1, 5)] });

        expect(run.next({}, 'failed')).toMatchObject({ type: 'jump' });
        expect(run.next({}, 'failed')).toBe('end');
    });

    it('throws the others from where he picks each up, the nearest first, at a run', () => {
        const run = script({
            loosePieces: [piece(1, 900), piece(2, 450, { homeX: 700 })],
        });
        expect(run.first).toEqual({ type: 'carry', piece: 2, pace: 'run' });

        expect(run.next({ monkeyX: 450 })).toEqual({
            type: 'face',
            direction: 'right',
        });
        expect(run.next()).toEqual({
            type: 'send',
            pieces: [2],
            path: 'arc',
            gap: 0,
        });
        expect(run.next({ loosePieces: [piece(1, 900)] })).toEqual({
            type: 'wait',
            ms: 100,
        });
        expect(run.next()).toEqual({ type: 'carry', piece: 1, pace: 'run' });
    });

    it('keeps the first of two pieces at the same distance, from the left without knowing where he is', () => {
        const pieces = [piece(1, 100), piece(2, -100), piece(3, 101)];

        expect(
            script({ loosePieces: pieces, monkeyX: undefined }).first,
        ).toMatchObject({ piece: 1 });
    });

    it('drops the one that would not leave his hands, and leaves it after two tries', () => {
        const run = script({ loosePieces: [piece(1, 500)] });
        for (let time = 1; time <= 2; time++) {
            expect(run.next()).toMatchObject({ type: 'face' });
            expect(run.next()).toMatchObject({ type: 'send' });
            expect(run.next({}, 'failed')).toMatchObject({ type: 'wait' });
            expect(run.next()).toEqual({ type: 'drop' });
            if (time === 1) {
                expect(run.next()).toMatchObject({ type: 'carry', piece: 1 });
            }
        }

        expect(run.next()).toBe('end');
    });

    it('takes another when he cannot reach one', () => {
        const run = script({ loosePieces: [piece(1, 500), piece(2, 900)] });
        expect(run.first).toMatchObject({ piece: 1 });

        expect(run.next({}, 'failed')).toMatchObject({
            type: 'carry',
            piece: 1,
        });
        expect(run.next({}, 'failed')).toMatchObject({
            type: 'carry',
            piece: 2,
        });
    });

    it('counts afresh the tries at a piece that got home and was broken again', () => {
        const run = script({ loosePieces: [piece(1, 500), piece(2, 900)] });
        run.next({}, 'failed');

        run.next({ loosePieces: [piece(2, 900)] }, 'failed');

        for (let time = 1; time <= 2; time++) {
            expect(
                run.next({ loosePieces: [piece(1, 500)] }, 'failed'),
            ).toMatchObject({ piece: 1 });
        }
        expect(run.next({}, 'failed')).toBe('end');
    });

    it('starts with what he has in his hands, put home at a run, or dropped', () => {
        const run = script({ carrying: [7], loosePieces: [piece(1, 500)] });
        expect(run.first).toEqual({ type: 'place', piece: 7, pace: 'run' });
        expect(run.next({ carrying: [] })).toMatchObject({ piece: 1 });

        const stuck = script({ carrying: [7] });
        expect(stuck.next({}, 'failed')).toEqual({ type: 'drop' });
        expect(stuck.next({ carrying: [] })).toBe('end');
    });

    it('deals the stack in his hands before anything else', () => {
        const run = script({
            carrying: [1, 2, 3],
            loosePieces: [letter(4, 500)],
        });
        expect(run.first).toMatchObject({
            type: 'send',
            pieces: [3, 2, 1],
            held: true,
        });

        expect(run.next({ carrying: [] })).toMatchObject({ type: 'jump' });
    });

    it('ends with the board, in short: strained at once, never dragged, never thrown', () => {
        const run = script({
            loosePieces: [board, piece(1, 500)],
            seed: 0,
        });
        expect(run.first).toMatchObject({ type: 'carry', piece: 1 });
        expect(run.next({ loosePieces: [board] }, 'failed')).toMatchObject({
            type: 'strain',
            piece: 9,
            pace: 'run',
        });
        // No pause.
        expect(run.next()).toEqual({ type: 'carry', piece: 9, pace: 'run' });
        expect(run.next()).toEqual({ type: 'place', piece: 9, pace: 'run' });
        expect(run.next({ loosePieces: [] })).toBe('end');
    });

    it('never drags the board, whatever the draw', () => {
        for (let turn = 1; turn <= 6; turn++) {
            const { first } = script({
                loosePieces: [board],
                seed: 0.5,
                starts: { 'monkey/rebuild': turn },
            });

            expect(first).toMatchObject({ type: 'strain' });
        }
    });

    it('leaves the board after two tries, and drops it if it does not fit', () => {
        const run = script({ loosePieces: [board] });
        expect(run.next({}, 'failed')).toMatchObject({ type: 'strain' });
        run.next();
        expect(run.next()).toMatchObject({ type: 'place' });
        expect(run.next({}, 'failed')).toEqual({ type: 'drop' });

        expect(run.next()).toBe('end');
    });

    it('sends everything from where it lies where nothing weighs, the board included', () => {
        const run = script({
            zeroGravity: true,
            loosePieces: [board, letter(1, 500), piece(2, 450)],
        });
        expect(run.first).toEqual({ type: 'pose', pose: 'flick', ms: 200 });

        expect(run.next()).toEqual({
            type: 'send',
            pieces: [1, 2, 9],
            path: 'straight',
            gap: 40,
        });
        expect(run.next({ loosePieces: [] })).toBe('end');
    });

    it('chooses again after a bomb', () => {
        const run = script({ loosePieces: [letter(1, 500), piece(2, 450)] });
        expect(run.first).toMatchObject({ type: 'jump' });

        expect(run.cut()).toMatchObject({ type: 'jump' });
        expect(run.cut()).toMatchObject({ type: 'carry', piece: 2 });
    });
});
