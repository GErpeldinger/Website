import { describe, expect, it } from 'vitest';
import {
    Ascent,
    isFedUp,
} from '../../../../../../assets/game/activities/monkey/search/fed_up';
import type { Context } from '../../../../../../assets/game/brain/behaviour';
import { answering, knowing, type Changing } from '../acting';

const robbed: Partial<Context> = {
    robbedAgain: true,
    reducedMotion: false,
    zeroGravity: false,
    perches: [{ x: 100, y: 200 }],
};

describe('having had enough', () => {
    const isIt = (over: Partial<Context> = {}): boolean =>
        isFedUp(knowing({ ...robbed, ...over }));

    it('is being robbed again so soon, with somewhere to go', () => {
        expect(isIt()).toBe(true);
        expect(isIt({ hanging: false, upOnPage: (): boolean => false })).toBe(
            true,
        );
    });

    it.each<Partial<Context>>([
        { robbedAgain: false },
        { robbedAgain: undefined },
        { hanging: true },
        { upOnPage: (): boolean => true },
        { reducedMotion: true },
        { reducedMotion: undefined },
        { zeroGravity: true },
        { zeroGravity: undefined },
        { perches: [] },
        { perches: undefined },
    ])('is not %o', (over) => {
        expect(isIt(over)).toBe(false);
    });
});

describe('going up to smoke in peace', () => {
    const climbing = (world: Changing): ReturnType<typeof answering> => {
        const ascent = new Ascent();
        return answering((act) => ascent.goUp(act), world);
    };
    const to = (x: number, y: number): unknown => ({
        type: 'go',
        to: { rest: { x, y } },
    });
    const pause = { type: 'wait', ms: 100 };
    const roofs = [
        { x: 0, y: 10 },
        { x: 1, y: 500, far: true },
        { x: 2, y: 600, far: true },
    ];

    it.each([
        [0, 1, 500],
        [0.49, 1, 500],
        [0.5, 2, 600],
        [0.99, 2, 600],
    ])('takes any roof there is: at %d, the one at %d', (roll, x, y) => {
        const { next } = climbing({ perches: roofs, roll });
        expect(next()).toEqual(to(x, y));
        expect(next()).toBe('end');
    });

    it('takes the first roof when no chance is drawn', () => {
        expect(climbing({ perches: roofs }).next()).toEqual(to(1, 500));
    });

    it('goes as high as he can where there is no roof', () => {
        const perches = [
            { x: 0, y: 300 },
            { x: 1, y: 100, far: false },
            { x: 2, y: 200 },
        ];
        expect(climbing({ perches }).next()).toEqual(to(1, 100));
    });

    it('starts again when something stops him, three times in all', () => {
        const { next } = climbing({ perches: roofs });
        expect(next()).toEqual(to(1, 500));
        // A blast lays him on his side: there is no way from there until he is up.
        expect(next({}, 'failed')).toEqual(pause);
        expect(next()).toEqual(to(1, 500));
        // The page has other places by now.
        const perches = [{ x: 7, y: 80 }];
        expect(next({ perches }, 'failed')).toEqual(pause);
        expect(next()).toEqual(to(7, 80));
        expect(next({}, 'failed')).toEqual(pause);
        expect(next()).toBe('end');
    });

    it('has nothing to go for once it is taken from him', () => {
        const { next } = climbing({ perches: roofs });
        next();
        expect(next({ cigarette: { x: 5, y: 5 } }, 'failed')).toEqual(pause);
        expect(next()).toBe('end');
    });

    it('waits for the visitor to put him down', () => {
        const { next } = climbing({ perches: roofs });
        next();
        expect(next({ free: false }, 'failed')).toEqual(pause);
        expect(next()).toEqual(pause);
        expect(next({ free: true })).toEqual(to(1, 500));
    });

    it('stays where he is when there is nowhere to go any more', () => {
        const { next } = climbing({ perches: roofs });
        next();
        expect(next({ perches: [] }, 'failed')).toEqual(pause);
        expect(next()).toBe('end');
        expect(climbing({}).next()).toBe('end');
    });

    it('is to be started again without a seat, while there is somewhere to go and he has not tried enough', () => {
        const ascent = new Ascent();
        const world: Changing = { perches: roofs };
        expect(ascent.isDue(knowing(world))).toBe(true);
        expect(ascent.isDue(knowing({ ...world, seats: [] }))).toBe(true);
        expect(ascent.isDue(knowing({ ...world, seats: [3] }))).toBe(false);
        expect(ascent.isDue(knowing({ perches: [] }))).toBe(false);

        for (const isDue of [true, true, false]) {
            const { next } = answering((act) => ascent.goUp(act), world);
            expect(next()).toEqual(to(1, 500));
            expect(next()).toBe('end');
            expect(ascent.isDue(knowing(world))).toBe(isDue);
        }
        expect(answering((act) => ascent.goUp(act), world).next()).toBe('end');
    });
});
