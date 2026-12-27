import type { Point } from '../events/game_events';
import type { MonkeyBody } from '../physics/monkey_body';
import { tilt } from '../physics/motion';
import type { PhysicsWorld } from '../physics/world';
import type { DeliveryPath } from '../ports/monkey';

// What he holds overhead: straight above his centre.
export const OVERHEAD: Point = { x: 0, y: -52 };

// The piece in his hands: where it belongs, where he holds it from his centre, and how it leans.
interface Carried {
    readonly id: number;
    readonly home: Point;
    readonly offset: Point;
    readonly angle: number;
}

// The piece he carries, if any, from the moment he takes it: it goes where he goes, whatever he is
// asked, until it is dropped, sent, put back, or not his any more.
export class Hands {
    readonly #world: () => PhysicsWorld;
    readonly #body: () => MonkeyBody;
    #carried: Carried | undefined;

    constructor(world: () => PhysicsWorld, body: () => MonkeyBody) {
        this.#world = world;
        this.#body = body;
    }

    get piece(): number | undefined {
        return this.#carried?.id;
    }

    // Piece `id` as he holds it, or undefined if it is not in his hands.
    holding(id: number): Carried | undefined {
        return this.#carried?.id === id ? this.#carried : undefined;
    }

    // Takes a piece from where it lies; undefined if it cannot be taken.
    take(id: number): Carried | undefined {
        const piece = this.#world().piece(id);
        if (!piece || !this.#world().take(id)) {
            return undefined;
        }
        const at = this.#body().position;
        this.#carried = {
            id,
            home: piece.home,
            offset: { x: piece.position.x - at.x, y: piece.position.y - at.y },
            angle: tilt(piece.angle),
        };
        return this.#carried;
    }

    // Holds it otherwise. Nothing once it is not his any more: he does not take it back.
    hold(offset: Point, angle: number): void {
        if (this.#carried) {
            this.#carried = { ...this.#carried, offset, angle };
        }
    }

    // Overhead and upright at once: a move cut short does not leave it frozen half way.
    settle(): void {
        this.hold(OVERHEAD, 0);
    }

    // His hands are empty; what becomes of the piece is the caller's.
    free(): void {
        this.#carried = undefined;
    }

    drop(): void {
        if (this.#carried) {
            this.#world().letGo(this.#carried.id);
            this.free();
        }
    }

    // Lets a piece fly home, out of his hands if he had it.
    send(id: number, path: DeliveryPath): boolean {
        const sent = this.#world().send(id, path);
        if (sent && this.piece === id) {
            this.free();
        }
        return sent;
    }

    // The piece is his unless the world was built again since.
    forget(): void {
        if (this.#carried && !this.#world().piece(this.#carried.id)?.taken) {
            this.free();
        }
    }

    // The piece goes where he goes. After `forget`: what is left is his, and taken.
    follow(): void {
        if (!this.#carried) {
            return;
        }
        const { id, offset, angle } = this.#carried;
        const at = this.#body().position;
        this.#world().carry(
            id,
            { x: at.x + offset.x, y: at.y + offset.y },
            angle,
        );
    }
}
