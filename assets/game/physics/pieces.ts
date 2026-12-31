import { Bodies, Body, Composite, Query } from 'matter-js';
import type { EventBus } from '../events/event_bus';
import type {
    FreedBy,
    GameEvents,
    PieceKind,
    Point,
} from '../events/game_events';
import type { DeliveryPath } from '../ports/monkey';
import type { LoosePiece, TurnedPiece } from '../ports/monkey_pieces';
import {
    MONKEY_HEIGHT,
    MONKEY_WIDTH,
    scaleOf,
    looseFilter,
    pieceBody,
    pinnedFilter,
    takenFilter,
    type Bounds,
    type PieceSpec,
} from './bodies';
import { Deliveries } from './deliveries';
import type { Delivery, Spot } from './delivery';
import { leanAtHome } from './askew';
import { boxOf, edgeSpot, type Stuck } from './edge';
import type { Hand } from './hand';
import type { Traits } from './kinds';
import { asLoose, liesStill } from './loose_piece';
import { QUIVER_MS, quiverAt } from './quiver';
import { freeze } from './motion';
import type { Stillness } from './rules';

const MAX_THROW = 32;
// How far from a piece a press still takes it: room for a letter's line box, taller than its body,
// and for what a falling piece moves between a mouse's press and its grab.
const GRAB = 40;

// This near, in his own px, the monkey touches it, before he pushes it: he goes 3 px a step. What only
// touches his head or his soles is not in his way.
const AHEAD = 4;
const CLEAR = 6;

// Where a loose piece is now, as an offset and a turn from its home.
export interface Placement {
    id: number;
    dx: number;
    dy: number;
    angle: number;
}

// Where a piece is, for the monkey to walk to it and put it back.
export interface PieceInfo extends Pick<Piece, 'ink' | 'taken'> {
    position: Point;
    angle: number;
    home: Point;
    // How much room it takes now, turned as it is.
    width: number;
    height: number;
    // As big as it is upright.
    uprightWidth: number;
    uprightHeight: number;
    pinned: boolean;
    held: boolean;
}

export interface Piece {
    readonly id: number;
    readonly kind: PieceKind;
    readonly ofName: boolean;
    readonly traits: Traits;
    // Upright.
    readonly width: number;
    readonly height: number;
    // Where its text is drawn, upright, from its middle.
    readonly ink: PieceSpec['ink'];
    readonly body: Body;
    readonly home: Point;
    // Held still, colliding like the page: at home, or planted in a side of the page.
    pinned: boolean;
    // How it is planted, from when it is thrown there, and for how long it shakes yet, in ms: it is as
    // loose as any other for who would take it.
    planted: (Stuck & { shaking: number }) | undefined;
    // How it leans at home when it was badly put there, in radians, from when it is thrown: 0 for straight.
    // It is as firm as one that is straight, and away from home for the rest.
    turned: number;
    // Lifted by the monkey, or on its way home: out of the simulation, he or its flight places it.
    taken: boolean;
}

// What a flight home may do besides: go to `stop` first, or end leaning by `lean`, in radians.
export interface Sending {
    readonly stop?: Spot | undefined;
    readonly lean?: number;
}

export interface PiecesOptions {
    events: EventBus<GameEvents>;
    bounds: Bounds;
    space: Composite;
    still: Pick<Stillness, 'disturb'>;
    hand: Pick<Hand, 'holds' | 'release' | 'take'>;
}

// At home, straight.
const isHome = ({ pinned, planted, turned }: Piece): boolean =>
    pinned && !planted && turned === 0;

// At home, but badly put.
const isTurned = ({ pinned, turned }: Piece): boolean => pinned && turned !== 0;

const centre = ({ position: { x, y } }: Body): Point => ({ x, y });

// The grab waits for the pointer to move: the piece may have flown home since the press.
const isNear = (body: Body, { x, y }: Point): boolean =>
    Query.collides(Bodies.circle(x, y, GRAB), [body]).length > 0;

// The page's pieces: each pinned at home until something frees it, then loose, in the visitor's
// hand, in the monkey's or flying home, where it is pinned again.
export class Pieces {
    readonly #options: PiecesOptions;
    readonly #pieces = new Map<number, Piece>();
    readonly #pieceOf = new WeakMap<Body, Piece>();
    readonly #deliveries = new Deliveries();

    constructor(specs: PieceSpec[], options: PiecesOptions) {
        this.#options = options;
        for (const spec of specs) {
            this.#add(spec);
        }
    }

    #add(spec: PieceSpec): void {
        const { x, y, ink, ofName = false, ...said } = spec;
        const body = pieceBody(spec);
        const piece = {
            ...said,
            ink,
            ofName,
            body,
            home: { x, y },
            pinned: true,
            planted: undefined,
            turned: 0,
            taken: false,
        };
        this.#pieces.set(piece.id, piece);
        this.#pieceOf.set(body, piece);
        Composite.add(this.#options.space, body);
    }

    // The pieces on their way home by themselves.
    get flying(): number[] {
        return this.#deliveries.running;
    }

    // It stopped on its way home, and waits to be sent on.
    astray(id: number): boolean {
        return this.#deliveries.astray(id);
    }

    // The visitor has one in hand.
    get held(): boolean {
        return [...this.#pieces.keys()].some((id) => this.#isHeld(id));
    }

    // Every one is back at home and pinned: none loose, held or carried.
    get allHome(): boolean {
        return this.#away().length === 0;
    }

    // The bodies of those off their home, whatever they are doing.
    get unpinnedBodies(): Body[] {
        return this.#away().map(({ body }) => body);
    }

    // Those the monkey can stand on, or hang from: held still, and not shaking any more.
    edges(): Piece[] {
        return this.pinned.filter(
            ({ planted, traits }) => traits.hangable && !planted?.shaking,
        );
    }

    // ... with his hands: none when they are full.
    holds(): Piece[] {
        const full = [...this.#pieces.values()].some((piece) =>
            this.#inHands(piece),
        );
        return full ? [] : this.edges();
    }

    // The piece a body is, if it is one.
    of(body: Body): Piece | undefined {
        return this.#pieceOf.get(body);
    }

    // Every loose piece's offset from home. A pinned one is not listed: its element is untouched.
    placements(): Placement[] {
        return this.#away().map(({ id, body, home }) => ({
            id,
            dx: body.position.x - home.x,
            dy: body.position.y - home.y,
            angle: body.angle,
        }));
    }

    // Where a piece is, or undefined for an id that is none.
    info(id: number): PieceInfo | undefined {
        const piece = this.#pieces.get(id);
        return (
            piece && {
                position: centre(piece.body),
                angle: piece.body.angle,
                home: { ...piece.home },
                width: piece.body.bounds.max.x - piece.body.bounds.min.x,
                height: piece.body.bounds.max.y - piece.body.bounds.min.y,
                uprightWidth: piece.width,
                uprightHeight: piece.height,
                ink: piece.ink,
                pinned: piece.pinned && !piece.planted,
                taken: piece.taken,
                held: this.#isHeld(id),
            }
        );
    }

    // Where every piece is now, whatever it is doing: one held or carried is still on screen.
    centres(): Point[] {
        return [...this.#pieces.values()].map(({ body }) => centre(body));
    }

    // The loose pieces the monkey could bring home now, with where each lies and belongs: not held
    // by the visitor, in his hands or on its way.
    loose(): LoosePiece[] {
        const { floor } = this.#options.bounds;
        return this.#lying().map((piece) => asLoose(piece, floor));
    }

    // Those at home that he put back badly.
    turned(): TurnedPiece[] {
        return this.#away()
            .filter(isTurned)
            .map(({ id, home }) => ({ id, homeX: home.x }));
    }

    // The loose pieces the monkey standing there touches on one side: -1 to his left, 1 to his right.
    beside({ x, y }: Point, side: number): number[] {
        const scale = scaleOf(this.#options.bounds);
        const ahead = Bodies.rectangle(
            x + side * AHEAD * scale,
            y,
            MONKEY_WIDTH * scale,
            (MONKEY_HEIGHT - 2 * CLEAR) * scale,
        );
        return this.#lying()
            .filter(({ body }) => Query.collides(ahead, [body]).length > 0)
            .map(({ id }) => id);
    }

    // Those a blast or the air can move: all but the ones in the monkey's hands.
    *exposed(): Generator<Piece> {
        for (const piece of this.#pieces.values()) {
            if (!this.#inHands(piece)) {
                yield piece;
            }
        }
    }

    // A body overlaps a loose piece, or a pinned one when `pinned`.
    overlap(body: Body, pinned: boolean): boolean {
        const solid = [...this.#pieces.values()]
            .filter((piece) => (pinned || !piece.pinned) && !piece.taken)
            .map((piece) => piece.body);
        return Query.collides(body, solid).length > 0;
    }

    // Puts a piece in the visitor's empty hand, at a point of the page. False if it can't be held.
    grab(id: number, at: Point): boolean {
        const piece = this.#pieces.get(id);
        if (
            !piece?.traits.grabbable ||
            this.#inHands(piece) ||
            !isNear(piece.body, at)
        ) {
            return false;
        }
        const { kind, ofName, body } = piece;
        const { events, hand } = this.#options;
        const caught = this.#deliveries.has(id);
        this.loosen(piece, 'grab');
        hand.take(
            {
                id,
                body,
                maxThrow: MAX_THROW,
                released: (speed, thrown) => {
                    if (thrown) {
                        events.emit('item.thrown', { id, kind, speed });
                    } else {
                        events.emit('item.dropped', { id, kind });
                    }
                },
            },
            at,
        );
        if (caught) {
            events.emit('item.caught', { id, kind });
        }
        events.emit('item.grabbed', { id, kind, at: { ...at }, ofName });
        return true;
    }

    // Unpins a piece: it is loose from here on. True if it leaves home, which is said: a planted one had
    // left already.
    free(piece: Piece, by: FreedBy): boolean {
        const leaves = isHome(piece);
        this.#unpin(piece);
        this.#simulate(piece);
        if (leaves) {
            const { id, kind } = piece;
            this.#options.events.emit('item.freed', { id, kind, by });
        }
        return leaves;
    }

    // The same, for one that may be flying home: its flight ends there.
    loosen(piece: Piece, by: FreedBy): boolean {
        this.letGo(piece.id);
        return this.free(piece, by);
    }

    // Zero gravity: every piece floats off.
    setAdrift(random: () => number): void {
        for (const piece of this.#pieces.values()) {
            // What the monkey holds is out of the simulation: nothing moves it but him.
            if (piece.taken) {
                continue;
            }
            this.free(piece, 'gravity');
            Body.setVelocity(piece.body, {
                x: (random() - 0.5) * 3,
                y: -1 - random() * 2,
            });
            Body.setAngularVelocity(piece.body, (random() - 0.5) * 0.05);
        }
    }

    // The monkey lifts a loose piece: it collides with nothing and goes where `carry` puts it.
    // False if it is pinned, held by the visitor or already taken.
    take(id: number): boolean {
        const piece = this.#pieces.get(id);
        if (!piece || isHome(piece) || piece.taken || this.#isHeld(id)) {
            return false;
        }
        this.#unpin(piece);
        piece.taken = true;
        freeze(piece.body);
        piece.body.collisionFilter = takenFilter();
        return true;
    }

    // Moves a taken piece, for the monkey to carry it, upright unless told how it leans.
    carry(id: number, at: Point, angle = 0): void {
        const piece = this.#pieces.get(id);
        if (piece?.taken) {
            Body.setPosition(piece.body, at);
            Body.setAngle(piece.body, angle);
        }
    }

    // Sends a loose piece home, from where it lies or from the monkey's hands: it flies there by
    // itself, colliding with nothing, or goes to `stop` first and stays there a while. It ends straight,
    // or leaning by `lean` if it has room to. False if it is home, held by the visitor or on its way, unless it is astray.
    send(
        id: number,
        path: DeliveryPath,
        { stop, lean = 0 }: Sending = {},
    ): boolean {
        const piece = this.#pieces.get(id);
        // Before it is taken, which stops it.
        const calm = piece && liesStill(piece);
        if (
            !piece ||
            (this.#deliveries.has(id) && !this.astray(id)) ||
            !(piece.taken || this.take(id))
        ) {
            return false;
        }
        piece.turned = leanAtHome(piece, lean, this.#options.bounds);
        this.#deliveries.start(
            id,
            {
                ...this.#from(piece),
                home: piece.home,
                lean: piece.turned,
                // In the air, it has nothing to stand up on.
                path: path === 'hop' && !calm ? 'arc' : path,
            },
            stop,
        );
        return true;
    }

    // Throws the piece in the monkey's hands into a side of the page, -1 for the left: over his head and
    // clear of every home, so that it covers nothing. False if he has not got it, or it has no room.
    plant(id: number, side: -1 | 1, random: () => number): boolean {
        const piece = this.#pieces.get(id);
        if (!piece || !this.#inHands(piece)) {
            return false;
        }
        const filled = [...this.#pieces.values()].flatMap((other) => [
            boxOf(other, { ...other.home, angle: 0 }),
            ...(other.planted ? [other.planted.box] : []),
        ]);
        const { bounds } = this.#options;
        const stuck = edgeSpot(piece, side, bounds, filled, random);
        if (!stuck) {
            return false;
        }
        piece.planted = { ...stuck, shaking: 0 };
        this.#deliveries.start(id, {
            ...this.#from(piece),
            home: stuck.spot,
            lean: stuck.spot.angle,
            path: 'dart',
        });
        return true;
    }

    // One has just planted itself, and still shakes.
    get quivering(): boolean {
        return [...this.#pieces.values()].some(({ planted }) =>
            Boolean(planted?.shaking),
        );
    }

    // Moves those flying on by `ms`, and pins the ones that got there: at home, or in the side, where they
    // shake for a while.
    deliver(ms: number): void {
        for (const { body, planted } of this.#pieces.values()) {
            if (planted?.shaking) {
                planted.shaking = Math.max(0, planted.shaking - ms);
                const at = quiverAt(planted, planted.shaking);
                Body.setPosition(body, at);
                Body.setAngle(body, at.angle);
            }
        }
        const home = this.#deliveries.step(ms, (id, at) => {
            this.carry(id, at, at.angle);
        });
        for (const id of home) {
            this.#land(id);
        }
    }

    // Turns a taken piece loose, at rest or at this speed: the monkey drops it, or something breaks its
    // flight home.
    letGo(id: number, velocity?: Point): void {
        const piece = this.#pieces.get(id);
        if (!piece?.taken) {
            return;
        }
        piece.taken = false;
        piece.planted = undefined;
        piece.turned = 0;
        this.#deliveries.stop(id);
        this.#simulate(piece);
        if (velocity) {
            Body.setVelocity(piece.body, velocity);
        }
        this.#options.still.disturb();
    }

    // Breaks every flight home.
    ground(): void {
        for (const id of this.#deliveries.running) {
            this.letGo(id);
        }
    }

    // Back to its home, pinned again, for the Rebuild.
    restore(id: number): void {
        const piece = this.#pieces.get(id);
        if (!piece || isHome(piece)) {
            return;
        }
        this.#deliveries.stop(id);
        if (this.#isHeld(id)) {
            this.#options.hand.release({ x: 0, y: 0 });
        }
        Body.setPosition(piece.body, piece.home);
        Body.setAngle(piece.body, 0);
        this.#unpin(piece);
        this.#pin(piece);
        this.#options.events.emit('item.restored', { id, kind: piece.kind });
    }

    // Where a flight starts, and what of the piece it depends on.
    #from({ body, height }: Piece): Pick<Delivery, 'from' | 'radius' | 'foot'> {
        return {
            from: { ...centre(body), angle: body.angle },
            radius: height / 2,
            foot: body.bounds.max.y,
        };
    }

    // Those held still, at home or in a side of the page.
    get pinned(): Piece[] {
        return [...this.#pieces.values()].filter(({ pinned }) => pinned);
    }

    #away(): Piece[] {
        return [...this.#pieces.values()].filter((piece) => !isHome(piece));
    }

    // It got where it was sent.
    #land(id: number): void {
        const piece = this.#pieces.get(id);
        if (!piece?.planted && !piece?.turned) {
            this.restore(id);
            return;
        }
        this.#deliveries.stop(id);
        this.#pin(piece);
        const { kind, planted } = piece;
        if (planted) {
            const { at, span } = planted;
            planted.shaking = QUIVER_MS;
            this.#options.events.emit('item.planted', { id, kind, at, span });
        }
    }

    #unpin(piece: Piece): void {
        const { id, kind, pinned, planted } = piece;
        piece.pinned = false;
        piece.planted = undefined;
        piece.turned = 0;
        if (pinned && planted) {
            this.#options.events.emit('item.uprooted', { id, kind });
        }
    }

    #pin(piece: Piece): void {
        freeze(piece.body);
        piece.body.collisionFilter = pinnedFilter();
        piece.pinned = true;
        piece.taken = false;
    }

    // Loose, and in nobody's hands.
    #lying(): Piece[] {
        return this.#away().filter(
            (piece) =>
                !piece.taken && !isTurned(piece) && !this.#isHeld(piece.id),
        );
    }

    #isHeld(id: number): boolean {
        return this.#options.hand.holds(id);
    }

    // The monkey holds it: nothing moves it but him.
    #inHands({ id, taken }: Piece): boolean {
        return taken && !this.#deliveries.has(id);
    }

    // Under the engine's laws from now on, colliding with everything.
    #simulate({ body }: Piece): void {
        Body.setStatic(body, false);
        body.collisionFilter = looseFilter();
    }
}
