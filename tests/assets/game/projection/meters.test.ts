import { describe, expect, it } from 'vitest';
import { HOUSE } from '../../../../assets/game/projection/house';
import { land } from '../../../../assets/game/projection/land';
import { metersIn } from '../../../../assets/game/projection/meters';
import { project } from '../../../../assets/game/projection/project';
import type { Shape } from '../../../../assets/game/projection/scene';
import { viewOf } from '../../../../assets/game/projection/view';
import { linesOf } from './picture';

const box = { x: 1138, y: 652, width: 58, height: 56 };

describe('the boxes by the road', () => {
    it.each([
        ['a desktop', 1280, 800, 92, box],
        ['a phone', 375, 812, 84, { x: 269, y: 686, width: 38, height: 42 }],
    ])(
        'stand where the page has them, on %s',
        (_, width, height, strip, on) => {
            const view = viewOf(
                { width, height, ground: height - strip },
                HOUSE,
            );
            const objects = metersIn(HOUSE, view, [on]);
            expect(objects).toMatchObject([
                { name: 'meter 0', color: 'cream' },
            ]);
            const front = linesOf(
                project({ ...HOUSE, objects }, { density: 1, narrow: false }),
            );
            // Each front has four lines, before what is seen of its sides.
            const seen = (from: number): number[] => {
                const points = front
                    .slice(from, from + 4)
                    .map((line) => land(line.from, HOUSE.camera, view));
                const [xs, ys] = [
                    points.map(({ x }) => x),
                    points.map(({ y }) => y),
                ] as const;
                return [
                    Math.min(...xs),
                    Math.min(...ys),
                    Math.max(...xs),
                    Math.max(...ys),
                ];
            };
            const { x, y } = on;
            const [right, foot] = [x + on.width, y + on.height];
            const near = (found: number[], wanted: number[]): void => {
                for (const [i, side] of wanted.entries()) {
                    expect(Math.abs((found[i] ?? NaN) - side)).toBeLessThan(
                        0.7,
                    );
                }
            };
            near(seen(0), [x, y + 6, right, foot]);
            near(seen(front.length / 2), [x - 3, y, right + 3, y + 6]);
        },
    );

    it('go back from the road, the lid a little further on both sides', () => {
        const view = viewOf({ width: 1280, height: 800, ground: 708 }, HOUSE);
        const [meter] = metersIn(HOUSE, view, [box]);
        const deep = (shape: Shape | undefined): number[] =>
            shape?.kind === 'box'
                ? [shape.corners[2], shape.corners[5]].map(
                      (z) => Math.round(z * 100) / 100,
                  )
                : [];

        expect(meter?.shapes.map(deep)).toEqual([
            [-8.02, -7.68],
            [-8.07, -7.64],
        ]);
    });

    it('are none that the page does not show, nor in a scene without any', () => {
        const view = viewOf({ width: 1280, height: 800, ground: 708 }, HOUSE);
        const hidden = { x: 0, y: 0, width: 0, height: 0 };

        expect(metersIn(HOUSE, view, [hidden, box])).toHaveLength(1);
        expect(metersIn({ ...HOUSE, meters: undefined }, view, [box])).toEqual(
            [],
        );
    });
});
