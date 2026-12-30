import { describe, expect, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import {
    ARMS,
    armsUp,
    dropTo,
    durationOf,
    ease,
    flightTo,
    isInReach,
    leapTo,
    letDown,
    pullUp,
    reachFor,
    snatch,
    springTo,
    STRETCH,
    type Grasp,
    type Stroke,
} from '../../../../assets/game/physics/strokes';
import { drawn } from './sampled';

const graspAt = (x: number, y: number): Grasp => ({
    at: { x, y },
    hands: [
        { x: x - 10, y },
        { x: x + 10, y },
    ],
});
const HOLD = graspAt(0, 0);
const parts = Array.from({ length: 121 }, (_, at) => at / 120);

const apart = (one: Point, other: Point): number =>
    Math.hypot(one.x - other.x, one.y - other.y);

// How far the farther hand is from its place on the hold.
const offHold = ({ at }: Stroke, part: number): number =>
    Math.max(
        ...at(part).hands.map((hand, side) =>
            apart(hand, HOLD.hands[side as 0 | 1]),
        ),
    );

const known = <Value>(value: Value | undefined): Value => {
    if (value === undefined) {
        throw new Error('He can’t.');
    }
    return value;
};

// From his feet: under it, near it, aside, far aside, and as high as he can.
const LEAPS: [string, Point][] = [
    ['under it', { x: 0, y: 120 }],
    ['near it', { x: 0, y: 40 }],
    ['aside', { x: -90, y: 120 }],
    ['far aside', { x: 170, y: 60 }],
    ['as far as he can', { x: 250, y: 44 }],
    ['as high as he can', { x: 0, y: 290 }],
];

describe('his hands', () => {
    it.each(LEAPS)(
        'take the hold in a leap from %s, and stay on it',
        (_from, from) => {
            const leap = known(leapTo(from, HOLD, 0));
            const { takes = 1 } = leap;
            expect(takes).toBeGreaterThan(0.7);
            expect(takes).toBeLessThan(1);
            for (const part of parts.filter((each) => each >= takes)) {
                expect(offHold(leap, part)).toBeLessThanOrEqual(2);
            }
        },
    );

    it('never go over it before they are on it', () => {
        for (const from of [
            { x: 0, y: 40 },
            { x: 0, y: 70 },
            { x: 30, y: 200 },
        ]) {
            const { at } = known(leapTo(from, HOLD, 0));
            const highest = parts.flatMap((part) =>
                at(part).hands.map(({ y }) => y),
            );
            expect(Math.min(...highest)).toBeGreaterThan(-2);
        }
    });

    it('leave a hold for another, take it, and stay on it', () => {
        for (const from of [graspAt(0, 120), graspAt(-130, 40)]) {
            const spring = known(springTo(from, HOLD));
            expect(spring.at(0).hands).toEqual(from.hands);
            const { takes = 1 } = spring;
            for (const part of parts.filter((each) => each >= takes)) {
                expect(offHold(spring, part)).toBeLessThanOrEqual(2);
            }
        }
    });

    it('stay on it as he pulls himself up, until he pushes on it', () => {
        const pull = pullUp(HOLD, { x: 0, y: 0 }, 0);
        for (const part of parts.filter((each) => each <= 0.8)) {
            expect(offHold(pull, part)).toBe(0);
        }
        expect(offHold(pull, 1)).toBeGreaterThan(10);
    });

    it('are never both off the holds of a reach, nor farther than an arm', () => {
        const from = graspAt(20, 50);
        const reach = reachFor(from, HOLD, true);
        for (const part of parts) {
            const { at, hands } = reach.at(part);
            const off = hands.flatMap((hand, side) =>
                [from, HOLD].map((each) =>
                    apart(hand, each.hands[side as 0 | 1]),
                ),
            );
            expect(Math.min(...off)).toBeLessThan(8);
            for (const hand of hands) {
                expect(apart(hand, at)).toBeLessThanOrEqual(STRETCH + 5);
            }
        }
    });
});

describe('a leap', () => {
    it('is none too high, nor too far, the less far the higher', () => {
        const from = { x: 0, y: 0 };
        const can = (x: number, up: number): boolean =>
            flightTo(from, { x, y: -up }) !== undefined;
        expect(can(0, 260)).toBe(true);
        expect(can(0, 270)).toBe(false);
        expect(can(262, 0)).toBe(true);
        expect(can(263, 0)).toBe(false);
        expect(can(230, 150)).toBe(false);
        // Counting on no more than what he can do.
        expect(flightTo(from, { x: 250, y: 0 }, 1)).toBeDefined();
        expect(flightTo(from, { x: 251, y: 0 }, 1)).toBeUndefined();
        expect(can(-200, 0)).toBe(true);
        expect(flightTo(from, { x: 0, y: -260 }, 1)).toBeUndefined();
        expect(leapTo({ x: 0, y: 320 }, HOLD, 0)).toBeUndefined();
        expect(springTo(graspAt(0, 320), HOLD)).toBeUndefined();
    });

    it('ends as he hangs from the hold', () => {
        for (const [, from] of LEAPS) {
            const { at } = known(leapTo(from, HOLD, 0));
            expect(apart(at(1).at, { x: 0, y: ARMS })).toBeLessThan(0.01);
        }
    });

    it('goes less far over a low hold than over a high one', () => {
        const over = (y: number): number => {
            const { at } = known(leapTo({ x: 0, y }, HOLD, 0));
            return ARMS - Math.min(...parts.map((part) => at(part).at.y));
        };
        expect(over(ARMS)).toBeCloseTo(4, 0);
        expect(over(ARMS + 32)).toBeCloseTo(8, 0);
        expect(over(250)).toBeCloseTo(12, 0);
    });

    it('starts with a deeper crouch when it is a high one, and as long as he is told', () => {
        const crouch = (y: number): number => {
            const { at } = known(leapTo({ x: 0, y }, HOLD, 0));
            return Math.max(...parts.map((part) => at(part).sink));
        };
        expect(crouch(ARMS + 140)).toBeCloseTo(8, 0);
        expect(crouch(ARMS + 141)).toBeCloseTo(16, 0);
        const { steps } = known(leapTo({ x: 0, y: 100 }, HOLD, 0));
        const { steps: longer } = known(leapTo({ x: 0, y: 100 }, HOLD, 0, 19));
        expect(longer - steps).toBe(10);
    });
});

// The owner has seen and kept these: a change of one of them is to be seen again.
describe('the moves, as they are settled', () => {
    it.each(LEAPS)('leaps from %s', (_from, from) => {
        const { steps, takes, at } = known(leapTo(from, HOLD, 3));
        expect({ steps, takes, ...drawn(at) }).toMatchSnapshot();
    });

    it.each([
        ['under it', 0, 120],
        ['aside', -130, 40],
    ])('springs from a hold %s', (_from, x, y) => {
        const { steps, takes, at } = known(springTo(graspAt(x, y), HOLD));
        expect({ steps, takes, ...drawn(at) }).toMatchSnapshot();
    });

    it.each([
        ['up', 8, 60, true],
        ['up, the left hand first', 8, 60, false],
        ['aside', -100, 10, true],
        ['down', -20, -50, true],
        ['up from far', 0, 118, false],
        ['level, the right hand first', -60, 0, true],
        ['level, the left hand first', -60, 0, false],
    ])('reaches %s', (_from, x, y, right) => {
        const { steps, at } = reachFor(graspAt(x, y), HOLD, right);
        expect({ steps, ...drawn(at) }).toMatchSnapshot();
    });

    it('pulls himself up, onto what is drawn a little lower', () => {
        const { steps, at } = pullUp(HOLD, { x: 6, y: 2 }, 4);
        expect({ steps, ...drawn(at, 20) }).toMatchSnapshot();
    });

    it('lets himself down the same way', () => {
        const soles = { x: 6, y: 2 };
        const [up, down] = [pullUp(HOLD, soles, 4), letDown(soles, HOLD, 4)];
        expect(down.steps).toBe(up.steps);
        for (const part of [0, 0.25, 0.5, 1]) {
            expect(down.at(part)).toEqual(up.at(1 - part));
        }
    });

    it.each([
        ['from a hold', 200],
        ['from low', 90],
        ['up onto what is over his feet', 50],
    ])('drops %s', (_from, y) => {
        const { steps, at } = dropTo(HOLD, { x: 12, y });
        expect({ steps, ...drawn(at) }).toMatchSnapshot();
    });

    it('grabs a hold in the air', () => {
        const { steps, at } = snatch({ x: 30, y: 90 }, HOLD);
        expect({ steps, ...drawn(at) }).toMatchSnapshot();
        expect(at(1).hands).toEqual(HOLD.hands);
        // As long wherever that is on the page.
        const { steps: there } = snatch({ x: 430, y: 90 }, graspAt(400, 0));
        expect(there).toBe(steps);
    });

    it('has his arms up in the air', () => {
        expect(armsUp({ x: 100, y: 200 })).toEqual({
            at: { x: 100, y: 156 },
            hands: [
                { x: 82, y: 156 },
                { x: 118, y: 156 },
            ],
        });
    });
});

describe('whether his arms reach another hold', () => {
    it.each([
        ['near, up', 0, 60, true],
        ['near, down', 0, -60, true],
        ['too far up', 0, 140, false],
        ['too far down', 0, -140, false],
        ['aside', 70, 0, true],
        ['too far aside', 130, 0, false],
    ])('%s', (_where, x, y, can) => {
        expect(isInReach(graspAt(x, y), HOLD)).toBe(can);
    });

    it('is just so at the very end of his arm, from a hand or the other', () => {
        const hold = (left: Point, right: Point): Grasp => ({
            at: { x: 0, y: 0 },
            hands: [left, right],
        });
        // His shoulders are at -15 and 15, 51 under the hold: 28 aside and 45 down is an arm, 53.
        const from = hold({ x: -43, y: 96 }, { x: 43, y: 96 });
        const above = { at: { x: 0, y: -20 } };
        const near = { x: 15, y: 30 };
        const both: Grasp = { ...above, hands: [{ x: -15, y: 30 }, near] };
        expect(isInReach(from, both)).toBe(true);
        for (const hands of [
            [{ x: -15, y: 200 }, near],
            [
                { x: -15, y: 30 },
                { x: 15, y: 200 },
            ],
        ] as [Point, Point][]) {
            expect(isInReach(from, { ...above, hands })).toBe(false);
        }
    });
});

describe('how long a move takes', () => {
    it('is longer for a longer one, and never short', () => {
        expect(durationOf('reach', 10)).toBe(24 / 60);
        expect(durationOf('reach', 60)).toBe(30 / 60);
        expect(durationOf('leap', 30)).toBe(39 / 60);
        expect(durationOf('rise', 30)).toBe(66 / 60);
    });

    it('goes slowly at both ends', () => {
        expect(ease(0.5)).toBe(0.5);
        expect(ease(0.25)).toBeCloseTo(0.156, 3);
        expect(ease(3, 2, 4)).toBe(0.5);
        expect([ease(1, 2, 4), ease(5, 2, 4)]).toEqual([0, 1]);
    });
});
