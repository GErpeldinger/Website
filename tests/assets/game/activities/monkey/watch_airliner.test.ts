import { describe, expect, it } from 'vitest';
import watch from '../../../../../assets/game/activities/monkey/watch_airliner';
import { answering, knowing } from './acting';
import { stage } from './stage';

const resting = {
    free: true,
    grounded: true,
    zeroGravity: false,
    airliner: { x: 400, y: 30 },
};
const look = (x: number): unknown => ({
    type: 'watch',
    at: { x, y: 30 },
    ms: 500,
});
const back = { type: 'watch', ms: 400 };

describe('an airliner over him, with nothing to do', () => {
    it('has him look up, over whatever his body does', () => {
        const { events, motor, log } = stage(
            { watch_airliner: watch },
            { context: { ...resting, roll: 0 } },
        );

        events.emit('airliner.passing', undefined);

        expect(motor.requests).toEqual([look(400)]);
        expect(motor.layers).toEqual(['overlay']);
        expect(log).toEqual(['+monkey/watch_airliner']);
    });

    it('does not always', () => {
        expect(watch.canStart(knowing({ ...resting, roll: 0.59 }))).toBe(true);
        expect(watch.canStart(knowing({ ...resting, roll: 0.6 }))).toBe(false);
        expect(watch.canStart(knowing(resting))).toBe(false);
    });

    it('takes him from nothing', () => {
        const busy = { ...resting, roll: 0, running: ['monkey/rebuild'] };
        expect(watch.canStart(knowing(busy))).toBe(false);
    });
});

describe('following it', () => {
    const following = (): ReturnType<typeof answering> =>
        answering((act) => watch.run(act.context(), act), {
            ...resting,
            running: ['monkey/watch_airliner'],
        });

    it('turns his head to where it is now, nine times, then brings it back', () => {
        const { next } = following();
        for (let i = 0; i < 9; i++) {
            const x = 400 + i * 20;
            expect(next({ airliner: { x, y: 30 } })).toEqual(look(x));
        }

        expect(next()).toEqual(back);
        expect(next()).toBe('end');
    });

    it('stops when it is gone', () => {
        const { next } = following();
        next();

        expect(next({ airliner: undefined })).toEqual(back);
        expect(next()).toBe('end');
    });

    it('stops when he has something to do', () => {
        const { next } = following();
        next();

        expect(
            next({ running: ['monkey/watch_airliner', 'monkey/flee_bomb'] }),
        ).toEqual(back);
        expect(next()).toBe('end');
    });
});
