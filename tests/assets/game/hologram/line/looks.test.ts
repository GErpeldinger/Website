import { describe, expect, it } from 'vitest';
import {
    lookAmong,
    PLAIN,
    type Look,
} from '../../../../../assets/game/hologram/line/looks';
import { AT_EASE } from '../../../../../assets/game/hologram/line/pose';
import { diceOf } from '../../../../../assets/game/projection/dice';

// The posture, the two rare ones, the five measures, then the side it looks to.
const of = (rolls: number[], others: Look[] = []): Look =>
    lookAmong(others, () => rolls.shift() ?? 0.5);
const flock = (name: string, count: number): Look[] => {
    const random = diceOf(name);
    const looks: Look[] = [];
    while (looks.length < count) {
        looks.push(lookAmong(looks, random));
    }
    return looks;
};

describe('the look of a swallow', () => {
    it('stays that of a swallow, however the dice fall', () => {
        expect(of([0, 1, 1, 0, 0, 0, 0, 0, 0])).toEqual({
            size: 0.88,
            round: 0.86,
            fork: 0.85,
            back: 0.3,
            throat: 0.35,
            facing: -1,
            pose: AT_EASE,
            posture: 'upright',
            rare: undefined,
        });
        expect(of([0, 1, 1, 1, 1, 1, 1, 1, 0.5])).toMatchObject({
            size: 1.12,
            round: 1.18,
            fork: 1.5,
            back: 0.8,
            throat: 0.75,
            facing: 1,
        });
    });

    it('has one of these postures', () => {
        const postures = Array.from({ length: 6 }, (_, i) => of([i / 6]));
        expect(
            Object.fromEntries(
                postures.map(({ posture, pose }) => [posture, pose]),
            ),
        ).toEqual({
            upright: AT_EASE,
            crouched: { ...AT_EASE, squash: 1, lean: 0.12 },
            stretched: { ...AT_EASE, squash: -0.6, lean: -0.05 },
            turned: { ...AT_EASE, head: -1 },
            curious: { ...AT_EASE, head: 0.1, squash: 0.35 },
            tired: { ...AT_EASE, droop: 1, lean: 0.06 },
        });
    });

    it('is not that of the others while a posture is free', () => {
        const ten = flock('swallows', 10);
        const postures = ten.map(({ posture }) => posture);
        expect(new Set(postures.slice(0, 6)).size).toBe(6);
        expect(new Set(postures.slice(6)).size).toBe(4);
    });

    it('is rarely a scruffy or a plump one, and never two of them', () => {
        const scruffy = of([0, 0.09]);
        expect(scruffy).toMatchObject({
            rare: 'scruffy',
            pose: { ...AT_EASE, fluff: 0.5 },
        });
        expect(of([0, 0.1, 0.1]).rare).toBeUndefined();
        const plump = of([0, 0.5, 0.09]);
        expect(plump).toMatchObject({
            rare: 'plump',
            round: 1.4,
            pose: { ...AT_EASE, squash: 0.3 },
        });
        expect(of([0, 0, 0], [scruffy]).rare).toBe('plump');
        expect(of([0, 0, 0], [scruffy, plump]).rare).toBeUndefined();
    });

    it('is the ordinary one of the flock, which flies by', () => {
        expect(PLAIN).toEqual({
            size: 1,
            round: 1,
            fork: 1,
            back: 0.55,
            throat: 0.55,
            pose: AT_EASE,
            facing: 1,
            posture: 'upright',
        });
    });
});
