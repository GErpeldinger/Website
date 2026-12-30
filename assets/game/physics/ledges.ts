import {
    Bodies,
    Body,
    Composite,
    Events,
    Query,
    Vector,
    Vertices,
    type Engine,
    type Pair,
} from 'matter-js';
import type { PieceSpec } from './bodies';
import { ledgeFilter } from './bodies';
import type { Piece, Pieces } from './pieces';

// It comes down on a ledge at this speed at most, in pixels per step: faster, it would go through a
// line of text in one.
const LANDS_AT = 8;
// This far under an edge, it still comes to lie on it: what it sinks in a step, or a hand that opens a
// little too low.
const CATCHES = 10;
// From this speed, it bounces once with this much of it. The engine only bounces what lands on a corner.
const HARD = 4;
const BOUNCE = 0.35;
// The fastest it turns on a ledge, in radians per step: so light a stick, landing on its end, would leave a
// letter cartwheeling.
const SPIN = 0.15;
// Standing on its end, it is tipped over at this speed at least.
const UPRIGHT = 0.9;
const TIP = 0.05;
// It lies on what leans less than 45 degrees.
const FLAT = 0.7;
// How far from its middle its ends are, in the monkey's own px.
const END = 5;
// Letters overlap by this much: at a seam, the stick would meet the side of the next one, not its top.
const SEAM = 4;
// Enough for a disc to have a flat top, where the cigarette can stay.
const SIDES = 28;

export interface LedgesOptions {
    specs: readonly PieceSpec[];
    pieces: Pick<Pieces, 'exposed'>;
    // How many px of the page one of the monkey's own is, whose cigarette it is.
    scale: number;
}

const ledgeOf = ({ traits, width, height, ink }: PieceSpec): Body => {
    const options = {
        isStatic: true,
        friction: 0.9,
        collisionFilter: ledgeFilter(),
    };
    if (traits.round) {
        return Bodies.polygon(0, 0, SIDES, width / 2, options);
    }
    return ink
        ? Bodies.rectangle(0, 0, width + SEAM, ink.bottom - ink.top, options)
        : Bodies.rectangle(0, 0, width, height, options);
};

const endsOf = ({ angle, position }: Body, scale: number): Vector[] =>
    [-END * scale, END * scale].map((x) =>
        Vector.add(position, Vector.rotate({ x, y: 0 }, angle)),
    );

// What the cigarette can lie on: the shape of each piece as it is drawn, which only the cigarette meets,
// and only from above. The pieces themselves never feel it, so it can move or break none of them.
export class Ledges {
    readonly #space: Composite;
    readonly #pieces: LedgesOptions['pieces'];
    readonly #specs: ReadonlyMap<number, PieceSpec>;
    readonly #scale: number;
    readonly #ledges = new Map<Piece, Body>();
    #cigarette: Body | undefined;
    #holder: Piece | undefined;
    // How fast it came down as it met a ledge: it only bounces if that one holds it.
    #landed = 0;

    constructor(engine: Engine, { specs, pieces, scale }: LedgesOptions) {
        this.#space = engine.world;
        this.#pieces = pieces;
        this.#scale = scale;
        this.#specs = new Map(specs.map((spec) => [spec.id, spec]));
        Events.on(engine, 'collisionStart', ({ pairs }) => {
            this.#meet(pairs, CATCHES);
            this.#landed = this.#cigarette?.velocity.y ?? 0;
        });
        Events.on(engine, 'collisionActive', ({ pairs }) => {
            this.#meet(pairs, Infinity);
        });
    }

    // The piece it lies on, if it does.
    get holder(): Piece | undefined {
        return this.#holder;
    }

    // Before the engine's step: the ledges are where the pieces are, and only while the cigarette can lie
    // on one. What the monkey carries, or what flies home, holds nothing.
    follow(cigarette: Body | undefined): void {
        const held = this.#holder !== undefined;
        this.#cigarette = cigarette;
        this.#holder = undefined;
        const there = new Set<Piece>();
        if (cigarette) {
            for (const piece of this.#pieces.exposed()) {
                if (!piece.taken) {
                    there.add(piece);
                    this.#place(piece);
                }
            }
            this.#slow(cigarette);
            if (held) {
                this.#settle(cigarette);
            }
        }
        this.#landed = 0;
        for (const [piece, ledge] of this.#ledges) {
            if (!there.has(piece)) {
                Composite.remove(this.#space, ledge);
                this.#ledges.delete(piece);
            }
        }
    }

    // It moves with the piece, and carries along what lies on it.
    #place(piece: Piece): void {
        const spec = this.#specs.get(piece.id);
        if (!spec) {
            return;
        }
        const {
            body: { angle, position },
        } = piece;
        const { top, bottom } = spec.ink ?? { top: 0, bottom: 0 };
        const at = Vector.add(
            position,
            Vector.rotate({ x: 0, y: (top + bottom) / 2 }, angle),
        );
        const known = this.#ledges.get(piece);
        const ledge = known ?? ledgeOf(spec);
        const moved = known ? Vector.sub(at, known.position) : { x: 0, y: 0 };
        const turned = known ? angle - known.angle : 0;
        Body.setPosition(ledge, at);
        Body.setVelocity(ledge, moved);
        Body.setAngle(ledge, angle);
        Body.setAngularVelocity(ledge, turned);
        if (!known) {
            this.#ledges.set(piece, ledge);
            Composite.add(this.#space, ledge);
        }
    }

    #slow(cigarette: Body): void {
        const { position, velocity } = cigarette;
        const under = [...this.#ledges.values()].filter(
            ({ bounds }) => bounds.min.y >= position.y,
        );
        const next = Vector.add(position, velocity);
        if (Query.ray(under, position, next).length > 0) {
            Body.setVelocity(cigarette, {
                x: velocity.x,
                y: Math.min(velocity.y, LANDS_AT),
            });
        }
    }

    #settle(cigarette: Body): void {
        const { angle, angularVelocity, velocity } = cigarette;
        const stands = Math.abs(Math.sin(angle)) > UPRIGHT;
        const turning = stands
            ? (angularVelocity < 0 ? -1 : 1) *
              Math.max(TIP, Math.abs(angularVelocity))
            : angularVelocity;
        Body.setAngularVelocity(
            cigarette,
            Math.max(-SPIN, Math.min(SPIN, turning)),
        );
        if (this.#landed > HARD) {
            Body.setVelocity(cigarette, {
                x: velocity.x,
                y: -Math.min(this.#landed, LANDS_AT) * BOUNCE,
            });
        }
    }

    // A ledge holds it from under. It goes in front of one it meets any other way, `deep` in it, until the
    // two have parted.
    #meet(pairs: readonly Pair[], deep: number): void {
        const cigarette = this.#cigarette;
        if (!cigarette) {
            return;
        }
        const met = [...this.#ledges].flatMap(([piece, ledge]) =>
            pairs
                .filter(
                    ({ bodyA, bodyB }) => bodyA === ledge || bodyB === ledge,
                )
                .map((pair) => ({ piece, ledge, pair })),
        );
        for (const { ledge, pair } of met) {
            const { depth, normal } = pair.collision;
            const up = pair.bodyA === ledge ? -normal.y : normal.y;
            pair.isSensor ||= depth > deep || up > -FLAT;
        }
        // Held with all of it inside one it is in front of, it would stay there: it goes in front of them all.
        // One end out, it lies across the seam of two letters.
        const inside = met.some(
            ({ ledge, pair }) =>
                pair.isSensor &&
                endsOf(cigarette, this.#scale).every((end) =>
                    Vertices.contains(ledge.vertices, end),
                ),
        );
        for (const { piece, pair } of met) {
            pair.isSensor ||= inside;
            if (!pair.isSensor) {
                this.#holder = piece;
            }
        }
    }
}
