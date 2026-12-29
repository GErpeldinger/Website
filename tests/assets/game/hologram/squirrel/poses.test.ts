import { describe, expect, it } from 'vitest';
import {
    mixPoses,
    PARTS,
    poses,
    upright,
} from '../../../../../assets/game/hologram/squirrel/poses';

const { sit, nibble, chew, flick, crouch, stretch, land } = poses;

describe('the poses of the squirrel', () => {
    it.each(Object.entries(poses))('%s has every part of it', (_, pose) => {
        for (const part of PARTS) {
            expect(pose[part]).toHaveLength(3);
        }
        expect(Object.keys(pose)).toHaveLength(PARTS.length);
    });

    it('holds each of them as it was drawn', () => {
        expect(poses).toMatchSnapshot();
    });

    it('sits a height of 1 high, and is longer than high on its feet', () => {
        const top = (sit.head[1] ?? 0) + (sit.head[2] ?? 0);
        expect(top).toBeCloseTo(1, 1);
        for (const pose of [crouch, stretch, land]) {
            const [nose = 0] = pose.nose;
            const [tail = 0] = pose.tail5;
            const [, back = 0] = pose.hip;
            expect(nose - tail).toBeGreaterThan(3 * back);
        }
    });

    it('moves its head and paws alone to eat, and the end of its tail to flick it', () => {
        const moved = (from: typeof sit, to: typeof sit): string[] =>
            PARTS.filter((part) => from[part] !== to[part]);
        expect(moved(nibble, chew)).toEqual(['head', 'nose', 'paw']);
        expect(moved(sit, flick)).toEqual(['tail3', 'tail4', 'tail5']);
    });
});

describe('mixPoses', () => {
    it('goes from one to the other, each part by as much', () => {
        expect(mixPoses(sit, crouch, 0)).toEqual(sit);
        expect(mixPoses(sit, crouch, 1).tail5[0]).toBeCloseTo(-1.28);
        const half = mixPoses(sit, crouch, 0.5);
        expect(half.hip[0]).toBeCloseTo(-0.1);
        expect(half.hip[1]).toBeCloseTo(0.24);
        expect(half.hip[2]).toBeCloseTo(0.22);
    });
});

describe('upright', () => {
    it('turns it by a quarter, its head up and its belly to the trunk', () => {
        const up = upright(stretch);
        expect(up.head).toEqual([-0.5, 0.47, 0.13]);
        expect(up.tail5).toEqual([-0.32, -1.46, 0.04]);
        expect(Object.keys(up)).toEqual([...PARTS]);
    });
});
