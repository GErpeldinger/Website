import { describe, expect, it } from 'vitest';
import {
    quickest,
    secondsOf,
    walk,
    type Link,
} from '../../../../assets/game/physics/steps';

describe('the parts of a way', () => {
    it('are a walk to a point, unless he is there', () => {
        expect(walk(100, 190)).toEqual([
            { type: 'walk', x: 190, seconds: 0.5 },
        ]);
        expect(walk(190, 100)).toEqual([
            { type: 'walk', x: 100, seconds: 0.5 },
        ]);
        expect(walk(100, 110)).toEqual([]);
        expect(walk(100, 111)).toHaveLength(1);
    });

    it('take the time of each of them', () => {
        expect(secondsOf([])).toBe(0);
        expect(secondsOf([...walk(0, 90), ...walk(0, 180)])).toBe(1.5);
    });

    it('are those of the quickest link, the first of two as quick', () => {
        const link = (far: number): Link => ({
            spot: { edge: {}, by: 'feet', x: far },
            steps: walk(0, far),
        });
        const [slow, quick, same] = [link(300), link(100), link(-100)];
        expect(quickest([])).toEqual([]);
        expect(quickest([slow, quick, same])).toEqual([quick]);
        expect(quickest([same, slow, quick])).toEqual([same]);
    });
});
