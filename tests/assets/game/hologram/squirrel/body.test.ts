import { describe, expect, it } from 'vitest';
import {
    eyeOf,
    limbsOf,
} from '../../../../../assets/game/hologram/squirrel/body';
import { poses } from '../../../../../assets/game/hologram/squirrel/poses';

const { sit, stretch } = poses;

const rounded = (pose: typeof sit, turn?: number): string[] =>
    limbsOf(pose, turn).map(
        ({ from, to, fur }) =>
            `${fur} ${[...from, ...to].map((n) => n.toFixed(3)).join(' ')}`,
    );

describe('limbsOf', () => {
    it('gives the circles it is made of', () => {
        expect(rounded(sit)).toMatchSnapshot();
        expect(rounded(stretch, -1)).toMatchSnapshot();
        // Its head on the way round.
        expect(rounded(sit, 0.5)).toMatchSnapshot();
    });

    it('draws the tail in one smooth curve, through each of its nodes', () => {
        const tail = limbsOf(sit).slice(0, 16);
        expect(tail[0]?.from).toEqual(sit.tail1);
        for (const [i, part] of (
            ['tail2', 'tail3', 'tail4', 'tail5'] as const
        ).entries()) {
            const end = tail[i * 4 + 3]?.to ?? [];
            for (const [k, value] of sit[part].entries()) {
                expect(end[k]).toBeCloseTo(value);
            }
        }
        for (const [i, limb] of tail.slice(1).entries()) {
            expect(limb.from).toEqual(tail[i]?.to);
        }
    });

    it('has one light belly', () => {
        const furs = limbsOf(sit).map(({ fur }) => fur);
        expect(furs.filter((fur) => fur === 'belly')).toHaveLength(1);
    });
});

describe('eyeOf', () => {
    it('is on the side it looks to', () => {
        const [head = 0] = sit.head;
        const [ahead, height] = eyeOf(sit);
        const [behind] = eyeOf(sit, -1);
        expect(ahead).toBeCloseTo(head + 0.18 * 0.38);
        expect(ahead + behind).toBeCloseTo(2 * head);
        expect(height).toBeCloseTo(0.872);
        expect(eyeOf(sit, 0.5)[0]).toBeCloseTo((3 * ahead + behind) / 4);
    });
});
