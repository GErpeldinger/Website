import type { Point } from '../events/game_events';
import type { MonkeyBody } from '../physics/monkey_body';
import { tilt } from '../physics/motion';
import { onPage, type PhysicsWorld, type Sending } from '../physics/world';
import type { DeliveryPath } from '../ports/monkey';
import { OVERHEAD, slots, sway } from './stack';

// A piece in his hands: where it belongs, where he holds it from his centre, and how it leans.
export interface Carried {
    readonly id: number;
    readonly height: number;
    readonly home: Point;
    readonly offset: Point;
    readonly angle: number;
}

// The pieces he carries, stacked, from the moment he takes each: they go where he goes, whatever
// he is asked, until they are dropped, sent, put back, or not his any more.
export class Hands {
    readonly #world: () => PhysicsWorld;
    readonly #body: () => MonkeyBody;
    // The bottom one first.
    #stack: readonly Carried[] = [];
    #time = 0;

    constructor(world: () => PhysicsWorld, body: () => MonkeyBody) {
        this.#world = world;
        this.#body = body;
    }

    get pieces(): readonly number[] {
        return this.#stack.map(({ id }) => id);
    }

    // Piece `id` as he holds it, or undefined if it is not in his hands.
    holding(id: number): Carried | undefined {
        return this.#stack.find((carried) => carried.id === id);
    }

    // Takes a piece from where it lies; undefined if it cannot be taken.
    take(id: number): Carried | undefined {
        const piece = this.#world().piece(id);
        if (!piece || !this.#world().take(id)) {
            return undefined;
        }
        const at = this.#body().position;
        const taken = {
            id,
            height: piece.uprightHeight,
            home: piece.home,
            offset: { x: piece.position.x - at.x, y: piece.position.y - at.y },
            angle: tilt(piece.angle),
        };
        this.#stack = [...this.#stack, taken];
        return taken;
    }

    // Where piece `id` rests, over his head or on the ones he took before.
    slot(id: number): Point {
        return this.#slots()[this.pieces.indexOf(id)] ?? this.#overhead;
    }

    // Holds one otherwise. Nothing once it is not his any more: he does not take it back.
    hold(id: number, offset: Point, angle: number): void {
        this.#stack = this.#stack.map((carried) =>
            carried.id === id ? { ...carried, offset, angle } : carried,
        );
    }

    // More than one piece: he cannot hold on to them when he is carried off himself.
    get unsteady(): boolean {
        return this.#stack.length > 1;
    }

    // His move is cut short, which must not leave the pieces frozen half way: overhead and upright at
    // once.
    settle(): void {
        const at = this.#slots();
        this.#stack = this.#stack.map((carried, level) => ({
            ...carried,
            offset: at[level] ?? this.#overhead,
            angle: 0,
        }));
    }

    // It is out of his hands; what becomes of it is the caller's.
    free(id: number): void {
        this.#stack = this.#stack.filter((carried) => carried.id !== id);
    }

    // At rest, or at this speed for the piece at that level.
    drop(speed?: (level: number) => Point): void {
        for (const [level, id] of this.pieces.entries()) {
            this.#world().letGo(id, speed?.(level));
        }
        this.#stack = [];
    }

    // Lets a piece fly home as told, out of his hands if he had it.
    send(id: number, path: DeliveryPath, how?: Sending): boolean {
        const sent = this.#world().send(id, path, how);
        if (sent) {
            this.free(id);
        }
        return sent;
    }

    // Throws one he has into a side of the page. False if he has not, or it has no room there.
    plant(id: number, side: -1 | 1): boolean {
        const planted =
            this.holding(id) !== undefined && this.#world().plant(id, side);
        if (planted) {
            this.free(id);
        }
        return planted;
    }

    // A piece is his unless the world was built again since.
    forget(): void {
        this.#stack = this.#stack.filter(
            ({ id }) => this.#world().piece(id)?.taken === true,
        );
    }

    // They go where he goes, swaying. After `forget`: what is left is his, and taken.
    follow(elapsed: number): void {
        this.#time += elapsed;
        const { position: at, scale } = this.#body();
        for (const [level, { id, offset, angle }] of this.#stack.entries()) {
            const lean = sway(level, this.#time, scale);
            this.#world().carry(
                id,
                { x: at.x + offset.x + lean.x, y: at.y + offset.y },
                angle + lean.angle,
            );
        }
    }

    get #overhead(): Point {
        return onPage(OVERHEAD, this.#body().scale);
    }

    #slots(): readonly Point[] {
        return slots(
            this.#stack.map(({ height }) => height),
            this.#body().scale,
        );
    }
}
