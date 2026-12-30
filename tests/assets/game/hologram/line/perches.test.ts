import { describe, expect, it } from 'vitest';
import {
    beyondOf,
    perchesOf,
} from '../../../../../assets/game/hologram/line/perches';
import type { Box } from '../../../../../assets/game/hologram/line/room';
import type { Seat } from '../../../../../assets/game/hologram/line/trips';
import type { Line } from '../../../../../assets/game/projection/scene';
import { lineScene, lineView } from './line_scene';

const perches: Line['perches'] = [
    { name: 'near', at: [1, 1, 0] },
    { name: 'far', at: [-2, 1, 10], narrow: 3 },
];
const on = (
    taken: Box[] = [],
    view = lineView(),
    most = 1000,
): (Seat | undefined)[] =>
    perchesOf(lineScene, { perches }, view, { taken, most });

describe('the perches', () => {
    it('are where the picture has them, as large as they are far', () => {
        expect(on()).toEqual([
            { x: 600, y: 400, metre: 100, hangs: 1 },
            { x: 400, y: 450, metre: 50, hangs: 1 },
        ]);
    });

    it('have no bird larger than those of the wire', () => {
        expect(on([], lineView(), 80)).toEqual([
            { x: 600, y: 400, metre: 80, hangs: 1 },
            { x: 400, y: 450, metre: 50, hangs: 1 },
        ]);
    });

    it('show as much of a tail as their object leaves in sight', () => {
        const flat = [{ name: 'box', at: [1, 1, 0] as const, hangs: 0.4 }];
        expect(
            perchesOf(lineScene, { perches: flat }, lineView(), {
                taken: [],
                most: 1000,
            }),
        ).toEqual([{ x: 600, y: 400, metre: 100, hangs: 0.4 }]);
    });

    it('move with their object on a narrow page', () => {
        expect(on([], lineView({ narrow: true }))).toEqual([
            { x: 600, y: 400, metre: 100, hangs: 1 },
            { x: 550, y: 450, metre: 50, hangs: 1 },
        ]);
    });

    it('are left out, and keep their rank, where the page has something', () => {
        // The first one's bird is 20 px to each side, and 45 px high over its feet.
        const card = { left: 0, right: 581, top: 300, bottom: 356 };
        expect(on([card])).toEqual([undefined, expect.anything()]);
        expect(on([{ ...card, right: 580 }])[0]).toBeDefined();
        expect(on([{ ...card, bottom: 355 }])[0]).toBeDefined();
        const low = { left: 0, right: 1000, top: 455, bottom: 500 };
        expect(on([card, low])).toEqual([undefined, undefined]);
    });

    it('are all in the page', () => {
        const isIn = (view: Parameters<typeof lineView>[0]): boolean =>
            on([], lineView(view))[0] !== undefined;
        expect(isIn({ width: 620 })).toBe(true);
        expect(isIn({ width: 619 })).toBe(false);
        expect(isIn({ center: -80 })).toBe(true);
        expect(isIn({ center: -81 })).toBe(false);
        expect(isIn({ horizon: 145 })).toBe(true);
        expect(isIn({ horizon: 144 })).toBe(false);
    });
});

it('has far points over the forest, whatever the page has there', () => {
    expect(beyondOf(lineScene, { beyond: [[0, 10, 190]] }, lineView())).toEqual(
        [{ x: 500, y: 450, metre: 5 }],
    );
});
