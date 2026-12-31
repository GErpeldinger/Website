import { describe, expect, it } from 'vitest';
import { toPlace } from '../../../../assets/game/motor/place_course';
import type { Place } from '../../../../assets/game/ports/scenery';

// 300 px of road, to half his size, then 30 px on to a seat.
const place: Place = {
    length: 300,
    at: (part) => ({
        x: 100 * part,
        y: 700 - 200 * part,
        size: 1 - part / 2,
        z: 400 * part,
    }),
    rest: { x: 130, y: 480, size: 0.4, z: 440 },
    pose: 'sit',
};
const course = toPlace(place);

describe('the course to a seat', () => {
    it('is the way there, on his feet', () => {
        expect(course.parts).toBe(2);
        expect(course.at(0.5)).toEqual({
            x: 50,
            y: 600,
            size: 0.75,
            z: 200,
            walks: true,
        });
        expect(course.at(1)).toEqual({
            x: 100,
            y: 500,
            size: 0.5,
            z: 400,
            walks: true,
        });
    });

    it('goes faster than on the road, and three times as fast at a run', () => {
        expect(course.stepsOf(0, 'walk')).toBe(60);
        expect(course.stepsOf(0, 'run')).toBe(20);
        expect(course.stepsOf(0, 'chase')).toBe(20);
    });

    it('ends with a hop onto it, his soles hanging under it, as long at any pace', () => {
        const middle = course.at(1.5);
        expect(middle).toMatchObject({ x: 115, z: 420, pose: 'sit' });
        expect(middle.size).toBeCloseTo(0.45);
        expect(middle.y).toBeCloseTo(490 - (14 - 8.5) * 0.45);
        expect(middle.walks).toBeUndefined();
        const end = course.at(2);
        expect(end).toMatchObject({ x: 130, size: 0.4, z: 440, pose: 'sit' });
        expect(end.y).toBeCloseTo(480 + 17 * 0.4);
        expect(course.stepsOf(1, 'walk')).toBeCloseTo(15.6);
        expect(course.stepsOf(1, 'run')).toBeCloseTo(15.6);
    });
});
