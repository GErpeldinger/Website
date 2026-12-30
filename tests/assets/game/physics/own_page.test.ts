import { describe, expect, it } from 'vitest';
import {
    pieceBody,
    type PieceSpec,
} from '../../../../assets/game/physics/bodies';
import { OwnPage } from '../../../../assets/game/physics/own_page';
import { traitsOf } from '../../../../assets/game/physics/kinds';
import { spec, TWICE, twice } from './world_fixture';

type Piece = PieceSpec & { body: ReturnType<typeof pieceBody> };

const built = (specs: PieceSpec[]): Piece[] =>
    specs.map((one) => ({ ...one, body: pieceBody(one) }));

// Two letters side by side whose tops are at 280, drawn 5 px lower than their boxes, and what he can only stand on at 400.
const LETTERS = [1, 2].map((id) =>
    spec(id, 400 + 50 * id, 300, {
        width: 50,
        traits: traitsOf('letter', {}),
        ink: { top: -15, bottom: 20 },
    }),
);
const page = (): OwnPage<Piece> => {
    const [holds, edges] = [LETTERS, [spec(3, 800, 420)]].map((specs) =>
        built(twice(specs)),
    ) as [Piece[], Piece[]];
    return new OwnPage({
        bounds: TWICE,
        pieces: { holds: (): Piece[] => holds, edges: (): Piece[] => edges },
    });
};

describe('the page as he sees it, half as big', () => {
    it('is as wide, and its floor as far, as in his own px', () => {
        expect(page()).toMatchObject({ scale: 2, width: 1000, floor: 700 });
        expect(
            new OwnPage({
                bounds: { width: 1000, floor: 700 },
                pieces: { holds: (): Piece[] => [], edges: (): Piece[] => [] },
            }).scale,
        ).toBe(1);
    });

    it('seats him where both his hips have something: 10 px of his own each side', () => {
        expect(page().seats({ x: 950, y: 560 })).toEqual([1, 2]);
        expect(page().seats({ x: 870, y: 560 })).toEqual([1, 1]);
        expect(page().seats({ x: 869, y: 560 })).toEqual([]);
        expect(page().seats({ x: 870, y: 573 })).toEqual([]);
    });

    it('draws what he stands on so much lower, in his own px', () => {
        expect(page().sinkAt({ x: 900, y: 560 })).toBeCloseTo(5);
    });

    it('finds the piece his hands close on, and where on the page', () => {
        const hold = page().holdNear({ x: 900, y: 580 }, 10);

        expect(hold?.piece.id).toBe(1);
        expect(hold?.piece.body.bounds.min.y).toBeCloseTo(560);
        expect(hold?.at.x).toBeCloseTo(900);
        expect(hold?.at.y).toBeCloseTo(570);
        expect(page().holdNear({ x: 900, y: 580 }, 4)).toBeUndefined();
        expect(page().holdNear({ x: 1000, y: 580 }, 10)?.piece.id).toBe(2);
    });

    it('gives how high on the page what is under his soles is', () => {
        const under = (y: number, far: number, over = 0): number | undefined =>
            page().edgeUnder({ x: 1600, y }, far, over);

        expect(under(780, 11)).toBeCloseTo(800, 0);
        expect(under(780, 9)).toBeUndefined();
        expect(under(820, 0, 11)).toBeCloseTo(800, 0);
        expect(under(820, 0, 9)).toBeUndefined();
    });
});
