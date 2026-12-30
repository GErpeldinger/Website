import { pointAt } from './land';
import type { Box, Scene, SceneObject, Shape } from './scene';
import type { View } from './view';

// A box of the page, in its pixels.
export interface PageBox {
    x: number;
    y: number;
    width: number;
    height: number;
}

// What a page box is in the scene, from its left bottom to its right top.
const cornersOf = (
    { x, y, width, height }: PageBox,
    [front, back]: readonly [number, number],
    camera: Scene['camera'],
    view: View,
): Box => {
    const at = (left: number, top: number): number[] => [
        ...pointAt({ x: left, y: top }, front, camera, view),
    ];
    const middle = x + width / 2;
    const [x0 = 0] = at(x, y);
    const [x1 = 0] = at(x + width, y);
    const [, y0 = 0] = at(middle, y + height);
    const [, y1 = 0] = at(middle, y);
    return [x0, y0, front, x1, y1, back];
};

// The boxes by the road, drawn where the page has them: their size is a text's or a finger's, and they stay at
// the page's edge, so no place in metres would do. One that the page doesn't show is left out.
export const metersIn = (
    { meters, camera }: Scene,
    view: View,
    boxes: readonly PageBox[],
): SceneObject[] => {
    if (!meters) {
        return [];
    }
    const { color, material, z, deep, lid } = meters;
    return boxes
        .filter(({ width }) => width > 0)
        .map(({ x, y, width, height }, index) => {
            const body = {
                x,
                y: y + lid.high,
                width,
                height: height - lid.high,
            };
            const top = {
                x: x - lid.over,
                y,
                width: width + 2 * lid.over,
                height: lid.high,
            };
            return {
                name: `meter ${String(index)}`,
                color,
                shapes: [
                    { box: body, sides: [z, z + deep] as const },
                    // The lid juts out in front too.
                    { box: top, sides: [z - 0.05, z + deep + 0.04] as const },
                ].map(({ box, sides }): Shape => ({
                    kind: 'box',
                    role: 'edge',
                    material,
                    corners: cornersOf(box, sides, camera, view),
                })),
            };
        });
};
