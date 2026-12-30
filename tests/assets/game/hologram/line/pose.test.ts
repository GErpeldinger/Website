import { expect, it } from 'vitest';
import {
    AT_EASE,
    changed,
    type Pose,
} from '../../../../../assets/game/hologram/line/pose';

const REST: Pose = {
    head: -1,
    nod: 0.2,
    squash: 1,
    lean: 0.1,
    droop: 1,
    fluff: 0.5,
    roll: 0.3,
    lift: 0.4,
    ahead: 0.6,
};

it('is as it was where nothing changes it', () => {
    expect(changed(REST, {}, 0.7)).toEqual(REST);
    expect(changed({ ...REST, wings: -1 }, {}, 1).wings).toBe(-1);
});

it('turns the head and the wing to where an act has them, by that much', () => {
    const act = { head: 1, nod: 1, droop: 0 };
    expect(changed(REST, act, 0)).toEqual(REST);
    expect(changed(REST, act, 0.5)).toMatchObject({
        head: 0,
        nod: expect.closeTo(0.6) as number,
        droop: 0.5,
    });
    expect(changed(REST, act, 1)).toMatchObject(act);
});

it('adds the rest of the act to how it sits', () => {
    const act = {
        squash: 1,
        lean: 1,
        fluff: 1,
        roll: 1,
        lift: 1,
        ahead: 1,
        wings: 0.5,
    };
    const pose = changed({ ...REST, wings: 1 }, act, 0);
    expect(pose).toMatchObject({
        squash: 2,
        lean: 1.1,
        fluff: 1.5,
        roll: 1.3,
        lift: 1.4,
        ahead: 1.6,
        wings: 0.5,
    });
});

it('looks ahead at ease, its wings folded', () => {
    const { head, wings, ...rest } = AT_EASE;
    expect(head).toBe(1);
    expect(wings).toBeUndefined();
    expect(new Set(Object.values(rest))).toEqual(new Set([0]));
});
