import { describe, expect, it } from 'vitest';
import { edgesOf, TALL } from '../../../../assets/game/physics/edges';
import type { Ledge } from '../../../../assets/game/physics/rails';
import { ledge } from './ledges_fixture';
import { BY_CART, BY_PIPE, FURTHER, ROOFS } from './roofs';

const PAGE = { width: 1000, floor: 700 };
const edges = (...ledges: Ledge[]): ReturnType<typeof edgesOf>['edges'] =>
    edgesOf(ledges, ledges, PAGE, { texts: [] }).edges;

describe('the edges of a page', () => {
    it('are as high over his soles as he is with both arms up', () => {
        expect(TALL).toBe(79);
    });

    it('are its road, from a wall to the other, where he may not stay', () => {
        const { road } = edgesOf([], [], PAGE, { texts: [] });
        expect(road.feet).toMatchObject({ from: 20, to: 980, rests: [] });
        expect(road.feet.at(500)).toBe(700);
    });

    it('are for his hands and his feet where he has room for both', () => {
        const [edge, ...others] = edges(ledge(1, [100, 300, 200]));
        expect(others).toEqual([]);
        expect(edge?.hands).toMatchObject({ from: 118, to: 282 });
        expect(edge?.feet).toMatchObject({ from: 113, to: 287 });
        expect(edge?.hands?.at(200)).toBe(300);
        expect(edge?.hands?.grip(200)).toMatchObject({
            id: 1,
            at: { x: 200, y: 300 },
        });
    });

    it('are for his hands on what is as narrow as he holds', () => {
        const [edge] = edges(ledge(1, [100, 300, 30]));
        expect(edge?.hands).toMatchObject({ from: 115, to: 115 });
    });

    it('are for his hands only on what leans', () => {
        const [edge, ...others] = edges(
            ledge(1, [100, 300, 200], { angle: 0.2 }),
        );
        expect(others).toEqual([]);
        expect(edge?.hands).toBeDefined();
        expect(edge?.feet).toBeUndefined();
    });

    it('are for his feet only where the ink is far under the letter’s top', () => {
        const drawnAt = (top: number): Ledge =>
            ledge(1, [100, 300, 200, 100], { ink: { top, bottom: 50 } });
        // 26 px under it at most.
        expect(edges(drawnAt(-24))[0]?.hands).toBeDefined();
        expect(edges(drawnAt(-23))[0]?.hands).toBeUndefined();
    });

    it('are none out of the page, on one side or the other', () => {
        expect(edges(ledge(1, [-300, 300, 200]))).toEqual([]);
        expect(edges(ledge(1, [1100, 300, 200]))).toEqual([]);
        const [left] = edges(ledge(1, [-50, 300, 200]));
        const [right] = edges(ledge(1, [900, 300, 200]));
        expect(left?.hands).toMatchObject({ from: 20, to: 132 });
        expect(right?.hands).toMatchObject({ from: 918, to: 980 });
    });

    it('are one for a line of letters, where he holds the nearest one', () => {
        const [edge, ...others] = edges(
            ledge(1, [100, 300, 50]),
            ledge(2, [150, 302, 50]),
        );
        expect(others).toEqual([]);
        expect(edge?.hands).toMatchObject({ from: 118, to: 182 });
        const at = (x: number): unknown => {
            const grip = edge?.hands?.grip(x);
            return grip && [grip.id, grip.at.x, grip.at.y];
        };
        expect(at(130)).toEqual([1, 130, 300]);
        expect(at(143)).toEqual([1, 132, 300]);
        expect(at(150)).toEqual([1, 132, 300]);
        expect(at(158)).toEqual([2, 168, 302]);
        expect(at(170)).toEqual([2, 170, 302]);
        expect(edge?.hands?.at(170)).toBe(302);
        // Asked again, it is not worked out again.
        expect(edge?.hands?.grip(170)).toBe(edge?.hands?.grip(170));
    });

    it('have the pieces and the texts he may not cover', () => {
        const piece = ledge(1, [100, 300, 200]);
        const text = { min: { x: 180, y: 250 }, max: { x: 220, y: 290 } };
        const other = ledge(2, [270, 250, 60]);
        const [edge] = edgesOf([piece], [piece, other], PAGE, {
            texts: [text],
        }).edges;
        expect(edge?.feet?.rests).toEqual([
            { from: 113, to: 160 },
            { from: 240, to: 250 },
        ]);
    });

    it('are the roofs of the picture after them', () => {
        const all = edgesOf([ledge(1, [100, 300, 200])], [], PAGE, {
            roofs: ROOFS,
            texts: [],
        }).edges;
        expect(all.map(({ roof }) => roof?.id)).toEqual([
            undefined,
            BY_PIPE,
            BY_CART,
            FURTHER,
        ]);
    });
});
