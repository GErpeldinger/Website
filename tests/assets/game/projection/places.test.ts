import { describe, expect, it } from 'vitest';
import { HOUSE } from '../../../../assets/game/projection/house';
import { land } from '../../../../assets/game/projection/land';
import {
    placeIn,
    placesOf,
    type Place,
} from '../../../../assets/game/projection/places';
import type { Scene } from '../../../../assets/game/projection/scene';
import type { Thing } from '../../../../assets/game/projection/sight';
import { viewOf } from '../../../../assets/game/projection/view';

// The eye is 1 m up, and the road 5 m away. The way goes 5 m ahead, then 10 m to the right.
const scene: Scene = {
    camera: { eye: [0, 1, 0], yaw: 0, focus: 10 },
    floor: 0,
    road: 5,
    colors: {},
    objects: [
        { name: 'pole', color: 'blue', shapes: [] },
        {
            name: 'bench',
            color: 'blue',
            at: [10, 0, 12],
            narrow: -4,
            rest: {
                way: [
                    [0, 5],
                    [0, 10],
                    [10, 10],
                ],
                spot: [0, 0.5, 0.5],
                pose: 'sit',
            },
            shapes: [],
        },
        {
            name: 'step',
            color: 'blue',
            rest: {
                way: [
                    [0, 5],
                    [0, 10],
                ],
                spot: [0, 0.5, 10],
                pose: 'sit',
            },
            shapes: [],
        },
    ],
};
const view = {
    ...viewOf({ width: 1440, height: 900, ground: 800 }, scene),
    center: 500,
    horizon: 300,
    focal: 100,
};
const HIM = { wide: 40, high: 70 };
const placeOf = (name: string, seen = view, height = 0.67 * 20): Place => {
    const place = placeIn(scene, seen, name, { wide: 40, high: height });
    if (!place) {
        throw new Error(`There is no ${name}.`);
    }
    return place;
};

describe('the places of a scene', () => {
    it('are the objects one can rest at', () => {
        expect(placesOf(scene)).toEqual(['bench', 'step']);
    });

    it('are nothing for another object, or none', () => {
        expect(placeIn(scene, view, 'pole', HIM)).toBeUndefined();
        expect(placeIn(scene, view, 'moon', HIM)).toBeUndefined();
    });
});

describe('the way to a place', () => {
    it('starts on the road, at full size, and is as long as the road shows it', () => {
        const { length, at } = placeOf('bench');

        expect(at(0)).toEqual({ x: 500, y: 320, size: 1, z: 0 });
        // 15 m, of 20 px each on the road.
        expect(length).toBeCloseTo(300);
    });

    it('goes at an even pace in the scene, so slower on the page the farther it is', () => {
        const { at } = placeOf('bench');

        // 2.5 m ahead, then the turn, then 5 m aside, then the end.
        expect(at(1 / 6)).toEqual({
            x: 500,
            y: expect.closeTo(300 + 100 / 7.5) as number,
            size: expect.closeTo(5 / 7.5) as number,
            z: expect.closeTo(50) as number,
        });
        expect(at(1 / 3).size).toBeCloseTo(0.5);
        expect(at(2 / 3)).toMatchObject({
            x: expect.closeTo(550) as number,
            y: 310,
            size: 0.5,
        });
        expect(at(1)).toMatchObject({ x: 600, y: 310, size: 0.5 });
    });

    it('ends at the object, at the height of its spot', () => {
        const { rest, pose } = placeOf('bench');

        expect(rest).toEqual({
            x: expect.closeTo(580) as number,
            y: expect.closeTo(304) as number,
            size: expect.closeTo(0.4) as number,
            z: expect.closeTo(150) as number,
        });
        expect(pose).toBe('sit');
        // One that says no place of its own is at the origin of the scene.
        expect(placeOf('step').rest).toEqual({
            x: 500,
            y: 305,
            size: 0.5,
            z: 100,
        });
    });

    it('turns the size of the perspective into the one that suits the object', () => {
        // Half as tall as he is in the scene, of 20 px a metre: twice as big there, half of that on the way.
        const { at, rest } = placeOf('bench', view, 0.67 * 10);

        expect(at(0).size).toBe(1);
        expect(at(2 / 3).size).toBeCloseTo(0.5 * (1 + 2 / 3));
        expect(at(1).size).toBeCloseTo(1);
        expect(rest.size).toBeCloseTo(0.8);
    });

    it('slides with the object in a narrow frame', () => {
        const { at, rest } = placeOf('bench', { ...view, narrow: true });

        expect(at(0).x).toBeCloseTo(420);
        expect(at(1).x).toBeCloseTo(560);
        expect(rest.x).toBeCloseTo(548);
        expect(placeOf('step', { ...view, narrow: true }).at(0).x).toBe(500);
    });
});

describe('a place behind the boxes by the road', () => {
    // From there to there, along the road and behind it, and what it hides of the page.
    const boxAt = (
        [left, right]: [number, number],
        hides = { left: 0, right: 0, top: 0, bottom: 0 },
    ): Thing => ({
        near: 15,
        takes: { left, right, top: 15, bottom: 45 },
        hides,
    });
    const placeBehind = (...boxes: Thing[]): ReturnType<typeof placeIn> =>
        placeIn(scene, view, 'bench', { wide: 40, high: 13.4 }, boxes);

    it('is reached the same when they are beside the way', () => {
        const [free, beside] = [placeBehind(), placeBehind(boxAt([530, 600]))];
        expect(beside?.length).toBe(free?.length);
        expect(beside?.at(0)).toEqual(free?.at(0));
    });

    it('is reached from beside them when they stand on the way, where that is the nearest', () => {
        const place = placeBehind(boxAt([490, 540]));
        const { x, y, size, z } = place?.at(0) ?? { x: 0, y: 0, size: 0, z: 0 };
        expect([y, size, z]).toEqual([320, 1, 0]);
        expect(x).toBeLessThan(470);
        expect(x).toBeGreaterThan(430);
        // The way goes on to the turn of the scene, then to the same seat.
        expect(place?.at(1)).toMatchObject({ x: 600, y: 310, size: 0.5 });
        expect(place?.rest).toEqual(placeBehind()?.rest);
        expect(place?.length).toBeGreaterThan(300);
    });

    it('is none where they leave no way to it', () => {
        expect(placeBehind(boxAt([-999, 9999]))).toBeUndefined();
    });

    it('is none when more than a third of him would be hidden there', () => {
        // He is seen from 572 to 588 there.
        const hiding = (left: number): Thing =>
            boxAt([900, 950], { left, right: 700, top: 0, bottom: 999 });
        expect(placeBehind(hiding(583))).toBeDefined();
        expect(placeBehind(hiding(582))).toBeUndefined();
        expect(placeBehind(hiding(583), hiding(582))).toBeUndefined();
    });
});

describe('the armchair of the house', () => {
    it.each([
        ['a large desktop', 1720, 1000, 92],
        ['a desktop', 1280, 800, 92],
        ['a narrow window', 860, 700, 92],
        ['a phone', 375, 812, 84],
        ['the narrowest phone', 320, 772, 84],
    ])(
        'is reached from the road, inside the page, on %s',
        (_name, width, height, strip) => {
            const ground = height - strip;
            const view = viewOf({ width, height, ground }, HOUSE);
            const place = placeIn(HOUSE, view, 'armchair', HIM);
            const start = place?.at(0);

            expect(start?.y).toBeCloseTo(ground, 0);
            expect(start?.size).toBeCloseTo(1, 2);
            // Half of him, and a little more.
            expect(start?.x).toBeGreaterThan(24);
            expect(start?.x).toBeLessThan(width - 24);
            // As tall for the armchair on every page: 67 cm of the scene.
            const [low, high] = [0, 1].map(
                (y) => land([10.03, y, 2.75], HOUSE.camera, view).y,
            ) as [number, number];
            const metre = low - high;
            expect(((place?.rest.size ?? 0) * 70) / metre).toBeCloseTo(0.67, 2);
            expect(place?.rest.y).toBeLessThan(place?.at(1).y ?? 0);
        },
    );
});
