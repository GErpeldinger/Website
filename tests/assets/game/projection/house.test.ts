import { describe, expect, it } from 'vitest';
import { HOUSE } from '../../../../assets/game/projection/house';
import { land } from '../../../../assets/game/projection/land';
import { project } from '../../../../assets/game/projection/project';
import type { Shape } from '../../../../assets/game/projection/scene';
import { viewOf } from '../../../../assets/game/projection/view';
import { hullOf, linesOf, printOf } from './picture';

describe('the house', () => {
    it.each([
        ['a desktop', 1440, 900, 92],
        ['a phone', 375, 812, 84],
        ['the narrowest phone', 320, 772, 84],
    ])(
        'stands whole in the frame of %s, off the road',
        (_name, width, height, strip) => {
            const view = viewOf(
                { width, height, ground: height - strip },
                HOUSE,
            );
            // Without the wood behind it, the floor, and the line, which crosses the page.
            const objects = HOUSE.objects.filter(
                ({ name }) =>
                    !['wood', 'tall trees', 'ground', 'power line'].includes(
                        name,
                    ),
            );
            const picture = project({ ...HOUSE, objects }, view);
            const places = [
                ...linesOf(picture).flatMap(({ from, to }) => [from, to]),
                ...hullOf(picture).map(({ at }) => at),
            ].map((point) => land(point, HOUSE.camera, view));
            const xs = places.map(({ x }) => x);
            const ys = places.map(({ y }) => y);
            expect(Math.min(...xs)).toBeGreaterThan(0);
            expect(Math.max(...xs)).toBeLessThan(width);
            expect(Math.max(...ys)).toBeLessThanOrEqual(view.ground);
        },
    );

    it('has an armchair on its floor, square to the wall, two thirds as high as a bin', () => {
        const objects = HOUSE.objects.filter(({ name }) => name === 'armchair');
        const picture = project(
            { ...HOUSE, objects },
            { density: 1, narrow: false },
        );
        const points = linesOf(picture).flatMap(({ from, to }) => [from, to]);
        const xs = points.map(([x]) => x - (objects[0]?.at?.[0] ?? 0));
        expect(Math.min(...xs)).toBeCloseTo(-Math.max(...xs));
        const ys = points.map(([, y]) => y);
        const height = Math.max(...ys) - HOUSE.floor;
        expect(Math.min(...ys)).toBeCloseTo(HOUSE.floor);
        expect(height).toBeGreaterThan(0.64);
        expect(height).toBeLessThan(0.7);
    });

    it('has the armchair between the car and the first bin, over neither', () => {
        // None of the three slides in a narrow frame, so one size of the page says it for all.
        const view = viewOf({ width: 1280, height: 800, ground: 708 }, HOUSE);
        const across = (
            name: string,
            only: (shape: Shape) => boolean = (): boolean => true,
        ): [number, number] => {
            const objects = HOUSE.objects
                .filter((object) => object.name === name)
                .map((object) => ({
                    ...object,
                    shapes: object.shapes.filter(only),
                }));
            expect(objects[0]?.narrow).toBeUndefined();
            const xs = linesOf(project({ ...HOUSE, objects }, view))
                .flatMap(({ from, to }) => [from, to])
                .map((point) => land(point, HOUSE.camera, view).x);
            return [Math.min(...xs), Math.max(...xs)];
        };
        const [left, right] = across('armchair');

        expect(left).toBeGreaterThan(across('car')[1] + 1);
        // The bins are the only things of the yard with a color of their own.
        expect(right).toBeLessThan(
            across('yard', (shape) => 'color' in shape)[0] - 1,
        );
    });

    it('keeps the picture settled', () => {
        const pictures = [
            { density: 1, narrow: false },
            { density: 0.4, narrow: true },
        ].map((view) => project(HOUSE, view));
        expect(pictures.map(printOf)).toMatchSnapshot();
    });
});
