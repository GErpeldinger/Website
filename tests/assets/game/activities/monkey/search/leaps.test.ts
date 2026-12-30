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

    it('is from nearer than 90 px', () => {
        expect(isDue({ cigarette: { x: 389.9, y: 500 } })).toBe(true);
        expect(isDue({ cigarette: { x: 390, y: 500 } })).toBe(false);
    });

    it('is from further, and higher, for a bigger one', () => {
        const over = { monkeyScale: 1.5 };
        const at = (x: number, y: number): boolean =>
            isDue({ ...over, cigarette: { x, y } });
        expect(at(300, 620.9)).toBe(true);
        expect(at(300, 621)).toBe(false);
        expect(at(434.9, 500)).toBe(true);
        expect(at(435, 500)).toBe(false);
    });

    it('is never at one a jump doesn’t get: up on the page, or out of his reach', () => {
        expect(isDue({ cigaretteUp: true })).toBe(false);
        expect(isDue({ cigaretteOutOfReach: true })).toBe(false);
    });
});

// The world says what is out of his arm's reach, the search what he takes: the same height.
it('takes without a jump what the world counts within his arm', () => {
    const overHisHead = 700 - 70 - SNATCH;

    expect(outOfArm(overHisHead, { width: 1000, floor: 700 })).toBe(false);
    expect(outOfArm(overHisHead - 0.1, { width: 1000, floor: 700 })).toBe(true);
});
