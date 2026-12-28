import type { Point } from '../events/game_events';
import type { MonkeyBody } from '../physics/monkey_body';
import { tilt } from '../physics/motion';
import type { PhysicsWorld, Spot } from '../physics/world';
import type { DeliveryPath } from '../ports/monkey';
import { OVERHEAD, slots, sway } from './stack';

// How he holds one: overhead, straining at an edge, or pulling it behind him.
export type Grip = 'carry' | 'strain' | 'drag';

// A piece in his hands: where it belongs, where he holds it from his centre, and how it leans.
export interface Carried {
    readonly id: number;
    readonly height: number;
    readonly home: Point;
    readonly offset: Point;
    readonly angle: number;
    readonly grip: Grip;
    // Taken by an edge, however he holds it since: it is too heavy to go where he goes.
    readonly byEdge: boolean;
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

    // How he holds the last one he took.
    get grip(): Grip | undefined {
        return this.#stack.at(-1)?.grip;
    }

    // Piece `id` as he holds it, or undefined if it is not in his hands.
    holding(id: number): Carried | undefined {
        return this.#stack.find((carried) => carried.id === id);
    }

    // Takes a piece from where it lies; undefined if it cannot be taken.
    take(id: number, grip: Grip = 'carry'): Carried | undefined {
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
            grip,
            byEdge: grip !== 'carry',
        };
        this.#stack = [...this.#stack, taken];
        return taken;
    }

    // Where piece `id` rests, over his head or on the ones he took before.
    slot(id: number): Point {
        return this.#slots()[this.pieces.indexOf(id)] ?? OVERHEAD;
    }

    // Holds one otherwise. Nothing once it is not his any more: he does not take it back.
    hold(id: number, offset: Point, angle: number, grip: Grip = 'carry'): void {
        this.#stack = this.#stack.map((carried) =>
            carried.id === id ? { ...carried, offset, angle, grip } : carried,
        );
    }

    // More than one piece, or one he took by an edge: he cannot hold on to it when he is carried off
    // himself.
    get unsteady(): boolean {
        return this.#stack.length > 1 || this.#byEdge;
    }

    // His move is cut short, which must not leave the pieces frozen half way: overhead and upright at
    // once, or where it is if he took it by an edge.
    settle(): void {
        if (this.#byEdge) {
            this.drop();
            return;
        }
        const at = this.#slots();
        this.#stack = this.#stack.map((carried, level) => ({
            ...carried,
            offset: at[level] ?? OVERHEAD,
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

    // Lets a piece fly home, by way of `stop` if told so, out of his hands if he had it.
    send(id: number, path: DeliveryPath, stop?: Spot): boolean {
        const sent = this.#world().send(id, path, stop);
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
        const at = this.#body().position;
        for (const [level, { id, offset, angle }] of this.#stack.entries()) {
            const lean = sway(level, this.#time);
            this.#world().carry(
                id,
                { x: at.x + offset.x + lean.x, y: at.y + offset.y },
                angle + lean.angle,
            );
        }
    }

    get #byEdge(): boolean {
        return this.#stack.at(-1)?.byEdge === true;
    }

    #slots(): readonly Point[] {
        return slots(this.#stack.map(({ height }) => height));
    }
}
