import { describe, expect, it } from 'vitest';
import {
    Leaps,
    SNATCH,
} from '../../../../../../assets/game/activities/monkey/search/leaps';
import {
    sight,
    type Sight,
} from '../../../../../../assets/game/activities/monkey/search/sight';
import { outOfArm } from '../../../../../../assets/game/physics/rules';
import { knowing } from '../acting';

// What he asks for and says of them is in search.test.ts. He stands at 300, the top of his head at 630.
const seen = (over: Parameters<typeof knowing>[0] = {}): Sight => {
    const found = sight(
        knowing({
            cigarette: { x: 300, y: 500 },
            monkeyX: 300,
            monkeyTop: 630,
            onFloor: true,
            pageWidth: 1000,
            ...over,
        }),
    );
    if (!found) {
        throw new Error('He sees none.');
    }
    return found;
};
const isDue = (over?: Parameters<typeof knowing>[0]): boolean =>
    new Leaps().isDue(seen(over));

describe('when he jumps', () => {
    it('is at one more than 6 px over his head, from the floor', () => {
        expect(isDue()).toBe(true);
        expect(isDue({ cigarette: { x: 300, y: 623.9 } })).toBe(true);
        expect(isDue({ cigarette: { x: 300, y: 624 } })).toBe(false);
        expect(isDue({ onFloor: false })).toBe(false);
    });

    it.each([
        { out: false, near: 389.9, far: 390 },
        { out: true, near: 310, far: 310.1 },
    ])(
        'is from nearer than 90 px, or right under one out of his reach ($out)',
        ({ out, near, far }) => {
            const at = (x: number): boolean =>
                isDue({
                    cigarette: { x, y: 500 },
                    cigaretteOutOfReach: out,
                });

            expect(at(near)).toBe(true);
            expect(at(far)).toBe(false);
        },
    );
});

// The world says what is out of his arm's reach, the search what he takes: the same height.
it('takes without a jump what the world counts within his arm', () => {
    const overHisHead = 700 - 70 - SNATCH;

    expect(outOfArm(overHisHead, 700)).toBe(false);
    expect(outOfArm(overHisHead - 0.1, 700)).toBe(true);
});
