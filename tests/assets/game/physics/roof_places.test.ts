import { describe, expect, it } from 'vitest';
import type {
    Edge,
    Feet,
    RoofEdge,
} from '../../../../assets/game/physics/edges';
import { roofEdges } from '../../../../assets/game/physics/roof_edges';
import {
    farPerches,
    restOnRoof,
} from '../../../../assets/game/physics/roof_places';
import type { Roof } from '../../../../assets/game/ports/scenery';
import { byCart, EYE } from './roofs';

// At the page's own size, 300 px long.
const flat: Roof = {
    ...byCart,
    line: [
        { x: 300, y: 300, z: 0 },
        { x: 648, y: 300, z: 0 },
    ],
};
const edgesOf = (...all: Roof[]): (Edge & { feet: Feet; roof: RoofEdge })[] =>
    roofEdges({ eye: EYE, all }, []) as (Edge & {
        feet: Feet;
        roof: RoofEdge;
    })[];

const restAt = (x: number, y: number): unknown => {
    const [edge] = edgesOf(flat);
    return edge && restOnRoof(edge.feet, edge.roof, { x, y });
};

describe('the place of a roof near a point of the page', () => {
    it('is the nearest one, and costs more the farther it is', () => {
        expect(restAt(324, 300)).toEqual({ x: 324, off: 0 });
        expect(restAt(474, 300)).toEqual({ x: 474, off: 0 });
        expect(restAt(624, 320)).toEqual({ x: 624, off: 1 });
        // One every 30 px.
        expect(restAt(363, 300)).toEqual({ x: 354, off: 0.45 });
    });

    it('is none 40 px away', () => {
        expect(restAt(324, 340)).toEqual({ x: 324, off: 2 });
        expect(restAt(324, 341)).toBeUndefined();
        expect(restAt(284, 300)).toEqual({ x: 324, off: 2 });
        expect(restAt(283, 300)).toBeUndefined();
    });

    it('is the only one there is on a point', () => {
        const [edge] = edgesOf(flat);
        const rests = [{ from: 400, to: 400 }];
        expect(
            edge &&
                restOnRoof({ ...edge.feet, rests }, edge.roof, {
                    x: 410,
                    y: 300,
                }),
        ).toEqual({ x: 400, off: 0.5 });
    });
});

describe('the places of a roof, as they are seen on the page', () => {
    it('are said once for all the ways up there, by their names', () => {
        const away: Roof = {
            ...byCart,
            line: byCart.line.map((at) => ({ ...at, z: 1000 })),
        };
        const edges = edgesOf(flat, { ...flat, by: 'pipe' }, away);
        expect(edges.flatMap(farPerches)).toEqual([
            {
                x: 474,
                y: 300,
                from: 324,
                to: 624,
                far: true,
                by: ['cart', 'pipe'],
            },
            // Half as big, 80 px over the horizon.
            { x: 675, y: 440, from: 612, to: 738, far: true, by: ['cart'] },
        ]);
    });

    it('are none for an edge of the page', () => {
        const { feet } = edgesOf(flat)[0] ?? {};
        const edge = { ...(feet && { feet }) };
        expect(farPerches(edge, 0, [edge])).toEqual([]);
    });
});
