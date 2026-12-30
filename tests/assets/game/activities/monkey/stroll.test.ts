import { describe, expect, it } from 'vitest';
import stroll from '../../../../../assets/game/activities/monkey/stroll';
import type { Context } from '../../../../../assets/game/brain/behaviour';
import { knowing } from './acting';
import { stage, type LiveContext, type Stage } from './stage';

const PERCH = { type: 'pose', pose: 'perch', ms: 1000 };

const idle: LiveContext = {
    onFloor: true,
    free: true,
    hasCigarette: true,
    inBackground: false,
    reducedMotion: false,
    zeroGravity: false,
    roll: 0,
    quietFor: 30_000,
    monkeyX: 480,
    perches: [
        { x: 100, y: 200 },
        { x: 500, y: 60 },
    ],
};

const VIEW = { type: 'go', to: { rest: { x: 100, y: 200 } } };

// The first to start half a minute after the page opened, with what comes before over.
const afterHalfAMinute = (context: LiveContext): Stage => {
    const set = stage({ stroll }, { context });
    context.quietFor = 29_999;
    set.advance(5000);
    expect(set.log).toEqual([]);
    context.quietFor = 30_000;
    set.advance(5000);
    return set;
};

describe('the monkey who climbs for the view', () => {
    it('climbs to a place after half a minute, sits there for a while, and comes down', () => {
        const context = { ...idle, seats: [3] };
        const { motor, advance, log } = afterHalfAMinute(context);
        expect(log).toEqual(['+monkey/stroll']);
        expect(motor.requests).toEqual([VIEW]);
        motor.finish();
        context.onFloor = false;
        advance(59_000);
        motor.finish();
        expect(motor.requests.slice(1)).toEqual([PERCH, PERCH]);
        advance(1000);
        motor.finish();
        expect(motor.requests.at(-1)).toEqual({
            type: 'go',
            to: { x: 480 },
            pace: 'walk',
            wary: true,
        });
        motor.finish();
        expect(log).toEqual(['+monkey/stroll', '-monkey/stroll:done']);
    });

    it('stays there when he is not up: nothing brings him down', () => {
        const { motor } = afterHalfAMinute({ ...idle, seats: [] });
        motor.finish();
        expect(motor.requests).toEqual([VIEW]);
    });

    it.each([
        [0, 1],
        [0.34, 1],
        [0.36, 3],
        [0.69, 3],
        // The other times, any of them.
        [0.7, 2],
        [0.76, 3],
        [0.99, 3],
    ])('goes to the roof seven times out of ten: at %d, to %d', (roll, x) => {
        const perches = [
            { x: 0, y: 9 },
            { x: 1, y: 9, far: true },
            { x: 2, y: 9 },
            { x: 3, y: 9, far: true },
        ];
        const { motor } = afterHalfAMinute({ ...idle, roll, perches });
        expect(motor.requests).toMatchObject([
            { type: 'go', to: { rest: { x } } },
        ]);
    });

    it('goes to any of them where there is no roof', () => {
        const { motor } = afterHalfAMinute({ ...idle, roll: 0.6 });
        expect(motor.requests).toMatchObject([{ to: { rest: { x: 500 } } }]);
    });

    it('goes again a few minutes later', () => {
        const { motor, advance, log } = afterHalfAMinute(idle);
        motor.finish('failed');
        advance(110_000);
        expect(log).toHaveLength(2);
        for (let i = 0; i < 12; i++) {
            advance(5000);
        }
        expect(log).toHaveLength(3);
    });

    it('goes back to what he does when it fails', () => {
        const { motor, log } = afterHalfAMinute(idle);
        motor.finish('failed');
        expect(motor.requests).toHaveLength(1);
        expect(log).toEqual(['+monkey/stroll', '-monkey/stroll:done']);
    });

    it.each<Partial<Context>>([
        { onFloor: false },
        { free: false },
        { hasCigarette: false },
        { inBackground: true },
        { reducedMotion: true },
        { zeroGravity: true },
        { perches: [] },
        { perches: undefined },
        { quietFor: 29_999 },
        { quietFor: undefined },
    ])('stays where he is with %o', (over) => {
        const may = (context: Partial<Context>): boolean =>
            stroll.canStart(knowing({ ...idle, ...context }));
        expect(may({})).toBe(true);
        expect(may(over)).toBe(false);
    });

    it('goes from one place to another too', () => {
        const up = { ...idle, onFloor: false, seats: [3] };
        expect(stroll.canStart(knowing(up))).toBe(true);
    });
});
