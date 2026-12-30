import { describe, expect, it, vi } from 'vitest';
import play from '../../../../../assets/game/activities/monkey/play';
import type { Context } from '../../../../../assets/game/brain/behaviour';
import { knowing } from './acting';
import { stage, type LiveContext, type Stage } from './stage';

const SEAT = { x: 501, y: 200 };
const GO = { type: 'go', to: { stand: SEAT } };
const PLAY = { type: 'play', ms: 8060 };
const DOWN = {
    type: 'go',
    to: { x: 480 },
    pace: 'walk',
    wary: true,
};

const idle: LiveContext = {
    onFloor: true,
    grounded: true,
    free: true,
    hasCigarette: true,
    inBackground: false,
    reducedMotion: false,
    zeroGravity: false,
    roll: 0.5,
    quietFor: 30_000,
    monkeyX: 480,
    playsAt: () => SEAT,
};

const started = (context: LiveContext = { ...idle }): Stage => {
    const set = stage({ play }, { context });
    set.advance(5000);
    return set;
};

describe('the monkey who plays the cards', () => {
    it('goes up to the row, plays his tune twice, and comes down', () => {
        const context = { ...idle };
        const { motor, log } = started(context);
        expect(motor.requests).toEqual([GO]);
        context.onFloor = false;
        motor.finish();
        expect(motor.requests).toEqual([GO, PLAY]);
        motor.finish();
        expect(motor.requests).toEqual([GO, PLAY, DOWN]);
        motor.finish();

        expect(log).toEqual(['+monkey/play', '-monkey/play:done']);
    });

    it.each([
        [0, true],
        [0.29, true],
        [0.3, false],
    ])('has a word about it three times in ten: at %d, %s', (roll, says) => {
        const { motor, events } = started({ ...idle, roll });
        const said = vi.fn();
        events.on('line.said', said);
        motor.finish();
        motor.finish();

        expect(said).toHaveBeenCalledTimes(says ? 1 : 0);
        expect(motor.requests[2]).toEqual(
            says ? { type: 'pose', pose: 'perch', ms: 2500 } : undefined,
        );
    });

    it('has none when he was stopped', () => {
        const { motor, log } = started({ ...idle, roll: 0 });
        motor.finish();
        motor.finish('failed');

        expect(log).toEqual(['+monkey/play', '-monkey/play:done']);
    });

    it('comes down when he is stopped too', () => {
        const context = { ...idle };
        const { motor } = started(context);
        motor.finish();
        context.onFloor = false;
        motor.finish('failed');
        expect(motor.requests).toEqual([GO, PLAY, DOWN]);
    });

    it('does nothing more when he can’t get there, or the seat is taken', () => {
        const { motor, log } = started();
        motor.finish('failed');
        expect(motor.requests).toEqual([GO]);
        expect(log).toEqual(['+monkey/play', '-monkey/play:done']);

        const seat = vi.fn<Context['playsAt'] & object>(() => undefined);
        seat.mockReturnValueOnce(SEAT);
        expect(started({ ...idle, playsAt: seat }).motor.requests).toEqual([]);
    });

    it('plays again four minutes later at the soonest', () => {
        const { motor, advance, log } = started();
        motor.finish('failed');
        for (let i = 0; i < 46; i++) {
            advance(5000);
        }
        expect(log).toHaveLength(2);
        for (let i = 0; i < 6; i++) {
            advance(5000);
        }
        expect(log).toHaveLength(3);
    });

    it.each<Partial<Context>>([
        { playsAt: undefined },
        { playsAt: (): undefined => undefined },
        { quietFor: 29_999 },
        { free: false },
        { reducedMotion: true },
    ])('stays where he is with %o', (over) => {
        const may = (context: Partial<Context>): boolean =>
            play.canStart(knowing({ ...idle, ...context }));
        expect(may({})).toBe(true);
        expect(may(over)).toBe(false);
    });

    it('only looks for a way there once all the rest is right', () => {
        const playsAt = vi.fn(() => SEAT);
        play.canStart(knowing({ ...idle, quietFor: 0, playsAt }));

        expect(playsAt).not.toHaveBeenCalled();
    });
});
