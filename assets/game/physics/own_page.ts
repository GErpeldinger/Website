import type { Point } from '../events/game_events';
import { scaleOf, type Bounds } from './bodies';
import { nearestHold, type Hold } from './holds';
import { onPage, own, ownPiece, type OwnPiece } from './own_px';
import { edgeUnder, seatsUnder, sinkUnder } from './seat';

type Piece = Parameters<typeof ownPiece>[0];

// What his hands close on, and where on the page.
export type Grasped<P extends Piece> = Pick<Hold<P>, 'at' | 'piece'>;

interface Options<P extends Piece> {
    readonly bounds: Bounds;
    // What he can hold on to, and stand on.
    readonly pieces: { holds: () => P[]; edges: () => P[] };
}

// The page as he sees it: what is asked of it is on the page, and what is far or high from him in his own px.
export class OwnPage<P extends Piece = Piece> {
    readonly scale: number;
    readonly width: number;
    readonly floor: number;
    readonly #pieces: Options<P>['pieces'];

    constructor({ bounds, pieces }: Options<P>) {
        this.scale = scaleOf(bounds);
        this.width = bounds.width / this.scale;
        this.floor = bounds.floor / this.scale;
        this.#pieces = pieces;
    }

    // The pieces under both his hips.
    seats(soles: Point): number[] {
        return seatsUnder(this.#seen(this.#pieces.holds()), this.own(soles));
    }

    // How far under his soles what he stands on is drawn.
    sinkAt(soles: Point): number {
        return sinkUnder(this.#seen(this.#pieces.holds()), this.own(soles));
    }

    // What his hands, at that point, close on within `reach`, and where on the page.
    holdNear(at: Point, reach: number): Grasped<P> | undefined {
        const holds = this.#pieces.holds();
        const hold = nearestHold(
            this.#seen(holds),
            this.own(at),
            reach,
            this.width,
        );
        const piece = holds.find(({ id }) => id === hold?.piece.id);
        return hold && piece && { piece, at: onPage(hold.at, this.scale) };
    }

    // How high on the page the first edge under his soles is, at most `far` under them or `over` over them.
    edgeUnder(soles: Point, far: number, over: number): number | undefined {
        const edges = this.#seen(this.#pieces.edges());
        const y = edgeUnder(edges, this.own(soles), far, over);
        return y === undefined ? undefined : y * this.scale;
    }

    own(at: Point): Point {
        return own(at, this.scale);
    }

    #seen(pieces: readonly P[]): OwnPiece[] {
        return pieces.map((piece) => ownPiece(piece, this.scale));
    }
}
