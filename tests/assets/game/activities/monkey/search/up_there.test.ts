import { describe, expect, it } from 'vitest';
import {
    sight,
    type Sight,
} from '../../../../../../assets/game/activities/monkey/search/sight';
import { UpThere } from '../../../../../../assets/game/activities/monkey/search/up_there';
import type { MonkeyRequest } from '../../../../../../assets/game/ports/monkey';
import type { Step } from '../../../../../../assets/game/brain/behaviour';
import type { Outcome } from '../../../../../../assets/game/ports/motor';
import { acting, knowing, play, type Changing } from '../acting';

const WAIT = { type: 'wait', ms: 100 };
const GOES = { type: 'go', to: 'cigarette', pace: 'run' };
const LOOKS = { type: 'pose', pose: 'gaze', ms: 350 };
const GRUMBLES = { type: 'pose', pose: 'gaze', ms: 900 };

// It lies still at the top of the page, 200 px to his right, and he is on the road.
const setup = (
    over: Changing = {},
): {
    world: Changing;
    act: ReturnType<typeof acting>;
    up: UpThere;
    seen: () => Sight;
    see: (over?: Changing, outcome?: Outcome) => Step<MonkeyRequest>[];
} => {
    const world: Changing = {
        now: 10_000,
        monkeyX: 300,
        monkeyTop: 630,
        onFloor: true,
        pageWidth: 1000,
        cigarette: { x: 500, y: 200 },
        cigaretteUp: true,
        cigaretteStill: true,
        ...over,
    };
    const act = acting(world);
    const up = new UpThere();
    const seen = (): Sight => {
        const known = sight(knowing(world));
        if (!known) {
            throw new Error('There is no cigarette.');
        }
        return known;
    };
    return {
        world,
        act,
        up,
        seen,
        see: (changed = {}, outcome = 'done'): Step<MonkeyRequest>[] => {
            Object.assign(world, changed);
            return play(up.seeTo(act, seen()), outcome).asked;
        },
    };
};

describe('a cigarette up on the page', () => {
    it('is what he goes for, unless he has a piece in his hands', () => {
        const isDue = (over?: Changing): boolean => {
            const { up, act, seen } = setup(over);
            return up.isDue(act, seen());
        };
        expect(isDue()).toBe(true);
        expect(isDue({ carrying: [] })).toBe(true);
        expect(isDue({ carrying: [3] })).toBe(false);
        expect(isDue({ cigaretteUp: false })).toBe(false);
    });

    it('is waited for until it lies still', () => {
        expect(setup({ cigaretteStill: false }).see()).toEqual([WAIT]);
    });

    it('is looked at before he goes, once, until it moves', () => {
        const { see } = setup();
        expect(see()).toEqual([LOOKS, GOES]);
        expect(see({ now: 11_000 })).toEqual([GOES]);
        see({ now: 12_000, cigaretteStill: false });
        expect(see({ now: 13_000, cigaretteStill: true })).toEqual([
            LOOKS,
            GOES,
        ]);
    });

    it('is not looked at from up there', () => {
        const { see } = setup({ onFloor: false });
        expect(see()).toEqual([GOES]);
        expect(see({ now: 11_000, onFloor: true })).toEqual([LOOKS, GOES]);
    });

    it('is thought about again when he can’t go, or got nowhere', () => {
        const { see } = setup();
        see();
        expect(see({ now: 11_000 }, 'failed')).toEqual([GOES, WAIT]);
        expect(see()).toEqual([GOES, WAIT]);
        expect(see({ now: 11_001 })).toEqual([GOES]);
    });
});

describe('when he fails to go, up on a piece', () => {
    const ON_PIECE = { onFloor: false, grounded: true };
    const DOWN = { type: 'go', to: { x: 300 } };

    it('he gets down after three times in a row, and starts again from the road', () => {
        const { see } = setup(ON_PIECE);
        const fails = (): unknown => see({}, 'failed');
        expect([fails(), fails(), fails()]).toEqual([
            [GOES, WAIT],
            [GOES, WAIT],
            [GOES, DOWN],
        ]);
        expect(fails()).toEqual([GOES, WAIT]);
    });

    it('he stays up there as long as he gets somewhere in between', () => {
        const { see } = setup(ON_PIECE);
        for (let time = 0; time < 3; time++) {
            see({}, 'failed');
            expect(see({}, 'failed')).toEqual([GOES, WAIT]);
            expect(see({ now: 11_000 + time })).toEqual([GOES]);
        }
    });

    it('he only waits on the road, or in the visitor’s hand', () => {
        for (const over of [{}, { onFloor: false }]) {
            const { see } = setup(over);
            see();
            for (let time = 0; time < 4; time++) {
                expect(see({}, 'failed')).toEqual([GOES, WAIT]);
            }
        }
    });
});

describe('with no way there', () => {
    const NONE = { cigaretteOutOfReach: true };
    const NEARER = { type: 'go', to: { x: 500 }, wary: true };

    it('is grumbled at from under it, now and then', () => {
        const { see, act, up, seen, world } = setup(NONE);
        const steps = up.seeTo(act, seen());
        expect(steps.next().value).toEqual(NEARER);
        world.monkeyX = 301;
        expect(steps.next('done').done).toBe(true);
        expect(act.say).not.toHaveBeenCalled();
        expect(see({ monkeyX: 495 })).toEqual([GRUMBLES]);
        expect(act.say.mock.calls).toEqual([
            ['upThere', undefined, { force: true }],
        ]);
        expect(see({ now: 13_499 })).toEqual([WAIT]);
        expect(see({ now: 13_500 })).toEqual([GRUMBLES]);
        expect(act.say).toHaveBeenCalledTimes(2);
    });

    it('is grumbled at from where a walk gets him no nearer', () => {
        const { see, act } = setup(NONE);
        expect(see()).toEqual([NEARER, GRUMBLES]);
        expect(act.say).toHaveBeenCalledOnce();
        expect(see({ now: 10_900 })).toEqual([NEARER, WAIT]);
        expect(see({ now: 13_500 }, 'failed')).toEqual([NEARER, GRUMBLES]);
    });

    it('is grumbled at from where he is, off the road', () => {
        const { see } = setup({ ...NONE, onFloor: false });
        expect(see()).toEqual([GRUMBLES]);
    });
});
