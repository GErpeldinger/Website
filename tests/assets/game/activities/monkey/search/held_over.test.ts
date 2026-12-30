import { describe, expect, it } from 'vitest';
import { HeldOver } from '../../../../../../assets/game/activities/monkey/search/held_over';
import {
    sight,
    type Sight,
} from '../../../../../../assets/game/activities/monkey/search/sight';
import type { Run } from '../../../../../../assets/game/brain/behaviour';
import type { MonkeyRequest } from '../../../../../../assets/game/ports/monkey';
import { acting, answering, knowing, type Changing } from '../acting';

const WAIT = { type: 'wait', ms: 100 };
const DOWN = { type: 'go', to: { x: 300 } };
const along = (x: number): object => ({
    type: 'go',
    to: { x },
    pace: 'chase',
    wary: true,
    stays: true,
});

// He is up on a piece, and the visitor holds it over him, 300 px to his right.
const above: Changing = {
    now: 10_000,
    monkeyX: 300,
    monkeyTop: 400,
    onFloor: false,
    grounded: true,
    upOnPage: () => true,
    pageWidth: 1000,
    cigarette: { x: 600, y: 300 },
    cigaretteHeld: true,
};

const seenIn = (world: Changing): Sight => {
    const seen = sight(knowing(world));
    if (!seen) {
        throw new Error('There is no cigarette.');
    }
    return seen;
};

// What he does, over and over.
const following = (over: Changing = {}): ReturnType<typeof answering> => {
    const world = { ...above, ...over };
    const heldOver = new HeldOver();
    return answering(function* (act): Run<MonkeyRequest> {
        for (;;) {
            yield* heldOver.follow(act, seenIn(world));
        }
    }, world);
};

describe('a cigarette held over him, up on a piece', () => {
    it('is not what he walks off after', () => {
        const isDue = (over?: Changing): boolean => {
            const world = { ...above, ...over };
            return new HeldOver().isDue(acting(world), seenIn(world));
        };
        expect(isDue()).toBe(true);
        expect(isDue({ zeroGravity: false })).toBe(true);
        expect(isDue({ zeroGravity: true })).toBe(false);
        expect(isDue({ cigaretteHeld: false })).toBe(false);
        // On a fallen piece or in a hop, nothing keeps him there.
        const nowhere = { upOnPage: (): boolean => false };
        expect(isDue(nowhere)).toBe(false);
        expect(isDue({ upOnPage: undefined })).toBe(false);
        const roof = { ...nowhere, inBackground: true };
        expect(isDue({ ...roof, seats: [-1] })).toBe(true);
        expect(isDue({ ...roof, seats: [] })).toBe(false);
        // Under his feet.
        expect(isDue({ cigarette: { x: 600, y: 496 } })).toBe(false);
    });

    it('is followed by longer steps when he is bigger', () => {
        const big = { monkeyScale: 1.5 };
        expect(following(big).next()).toEqual(along(360));
        const near = { ...big, cigarette: { x: 330, y: 300 } };
        expect(following(near).next()).toEqual(along(330));
    });

    it('is followed along it, 40 px at a time', () => {
        const { next } = following();
        expect(next()).toEqual(along(340));
        expect(next({ monkeyX: 340 })).toEqual(along(380));
        expect(next({ monkeyX: 380, cigarette: { x: 100, y: 300 } })).toEqual(
            along(340),
        );
        expect(next({ monkeyX: 341, cigarette: { x: 360, y: 300 } })).toEqual(
            along(360),
        );
    });

    it('is waited for at the end of it, for as long as no jump gets it', () => {
        const { next } = following({ cigaretteOutOfReach: true });
        next();
        for (let time = 0; time < 30; time++) {
            expect(next()).toEqual(WAIT);
            expect(next({ now: 10_000 + time * 100 })).toEqual(along(340));
        }
    });

    it('takes him down after a second there, when he can jump at it from the road', () => {
        const { next } = following();
        next();
        expect(next({ monkeyX: 300.9 })).toEqual(WAIT);
        next({ now: 10_999, monkeyX: 300 });
        expect(next()).toEqual(WAIT);
        next({ now: 11_000 });
        expect(next()).toEqual(DOWN);
    });

    it('gives him that second again once he has moved', () => {
        const { next } = following();
        next();
        next();
        next({ now: 10_900 });
        expect(next({ monkeyX: 301 })).toEqual(along(341));
        next();
        next({ now: 11_800 });
        expect(next()).toEqual(WAIT);
    });

    it('is waited for from right under it, or from a roof', () => {
        expect(following({ cigarette: { x: 310, y: 300 } }).next()).toEqual(
            WAIT,
        );
        expect(following({ inBackground: true, seats: [-1] }).next()).toEqual(
            WAIT,
        );
    });

    it('is waited for where the world does not say where he is any more', () => {
        const { next } = following();
        next();
        expect(next({ monkeyX: undefined })).toEqual(WAIT);
    });
});
