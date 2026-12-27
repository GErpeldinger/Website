import { describe, expect, it } from 'vitest';
import {
    COLOR,
    WALLS,
    beamOf,
    blend,
    looks,
    settledOf,
} from '../../../../assets/game/projection/looks';

describe('looks', () => {
    it("shows most of the colors, and little of the walls'", () => {
        expect([COLOR, WALLS]).toEqual([0.75, 0.2]);
    });

    it('goes from one light to the other', () => {
        expect(blend(looks.night, looks.day, 0)).toEqual(looks.night);
        expect(blend(looks.night, looks.day, 1)).toEqual(looks.day);
        const half = blend(looks.night, looks.day, 0.5);
        expect(half.night).toBe(0.5);
        expect(half.power).toBeCloseTo(1.1);
        expect(half.over).toBeCloseTo(0.3);
        expect(half.dense).toBeCloseTo(1.225);
        expect(half.veil).toEqual([0.01, 0.085, 0.17, 0.37]);
    });

    it('lights the beam up while the picture arrives', () => {
        expect(beamOf(0, 1)).toBe(0.12);
        expect(beamOf(0.5, 1)).toBeCloseTo(0.695);
        expect(beamOf(0.9, 1)).toBe(1);
        expect(beamOf(1, 1)).toBe(1);
        expect(beamOf(0.5, 2)).toBeCloseTo(1.39);
    });

    it('settles in the last quarter', () => {
        expect([0, 0.5, 0.75, 0.875, 1].map(settledOf)).toEqual([
            0, 0, 0, 0.5, 1,
        ]);
    });
});
