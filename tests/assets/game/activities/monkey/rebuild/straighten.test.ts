import { describe, expect, it } from 'vitest';
import { straighten } from '../../../../../../assets/game/activities/monkey/rebuild/straighten';
import { acting, play } from '../acting';

const world = { monkeyX: 400, reducedMotion: false, zeroGravity: false };
const gesture = (homeX: number): unknown[] => [
    { type: 'face', direction: homeX < 400 ? 'left' : 'right' },
    { type: 'wait', ms: 250 },
    {
        type: 'go',
        to: { x: Math.max(200, Math.min(600, homeX)) },
        pace: 'run',
        through: true,
    },
    { type: 'wait', ms: 200 },
    { type: 'jump', vx: 0, vy: -7, top: true },
    { type: 'send', pieces: [3], path: 'arc', gap: 0 },
    { type: 'pose', pose: 'swat', ms: 200 },
];

describe('a piece at home, badly put', () => {
    it.each([100, 250, 460, 900])(
        'is slapped straight from under it, or from a distance (%d)',
        (homeX) => {
            const act = acting(world);

            expect(play(straighten(act, { id: 3, homeX }))).toEqual({
                asked: gesture(homeX),
                end: 1,
            });
            // A word when nothing else is being said: there may be several.
            expect(act.say.mock.calls).toEqual([['crooked', undefined, {}]]);
        },
    );

    it('counts for nothing when it does not leave', () => {
        const run = straighten(acting(world), { id: 3, homeX: 460 });
        run.next();
        for (let step = 0; step < 5; step++) {
            run.next('done');
        }
        run.next('failed');
        expect(run.next('done')).toEqual({ value: 0, done: true });
    });
});
