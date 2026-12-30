import { Body, Events, Vector, type Engine, type Pair } from 'matter-js';
import type { EventBus } from '../events/event_bus';
import type { GameEvents, HitAgainst, Point } from '../events/game_events';
import { GROUND, raise } from './bodies';
import type { Bombs } from './bombs';
import type { Hand } from './hand';
import type { MonkeyBody } from './monkey_body';
import type { Piece, Pieces } from './pieces';
import { holdsUp, hurtsMonkey, isHardHit, LOW } from './rules';
import { shockOf } from './shock';

export interface ContactsOptions {
    events: EventBus<GameEvents>;
    pieces: Pick<Pieces, 'free' | 'of'>;
    bombs: Pick<Bombs, 'has'>;
    hand: Pick<Hand, 'body'>;
    monkey: () => MonkeyBody | undefined;
}

// What struck a pinned piece, how fast it went and what it weighed then: the engine slows it at once,
// and a piece sent or put home before the next step weighs an infinity.
interface Strike {
    by: Body;
    velocity: Point;
    mass: number;
}

// Bodies that meet are no deeper in one another than they went in a step. Deeper by this much, one was
// put where the other is: a piece back home over the monkey.
const PUT_THERE = 4;
// A step up leaves him this far over it, or the edge would hold him back again.
const CLEAR = 0.5;

const between = (one: Vector, other: Vector): number =>
    Vector.magnitude(Vector.sub(one, other));

const isPutThere = ({ bodyA, bodyB, collision }: Pair): boolean =>
    collision.depth > between(bodyA.velocity, bodyB.velocity) + PUT_THERE;

// What the engine reports of the bodies that touch, kept until the step is over: nothing is
// freed, and no event is emitted, in the middle of a collision.
export class Contacts {
    readonly #options: ContactsOptions;
    // Struck hard enough to come loose, and by what.
    readonly #broken = new Map<Piece, Strike>();
    #bumps: GameEvents['item.bumped'][] = [];
    #hits: GameEvents['item.hit'][] = [];
    #monkeyHits: GameEvents['monkey.hit'][] = [];
    #supported = false;
    // The monkey and each pinned piece he is not in front of, while they touch. The piece comes first: it
    // was made before him.
    #met: Pair[] = [];

    constructor(engine: Engine, options: ContactsOptions) {
        this.#options = options;
        Events.on(engine, 'collisionStart', ({ pairs }) => {
            for (const pair of pairs) {
                this.#passInFront(pair, isPutThere(pair));
                this.#collide(pair);
            }
        });
        // A new contact only shows from its second step (its first goes to collisionStart), so
        // standing on a piece is noticed one step late: harmless.
        Events.on(engine, 'collisionActive', ({ pairs }) => {
            for (const pair of pairs) {
                this.#passInFront(pair);
            }
            this.#supported = pairs.some((pair) => this.#holdsUp(pair));
            this.#met = pairs.filter(
                (pair) =>
                    !pair.isSensor &&
                    this.#meetsPinned(pair, this.#options.monkey()?.body),
            );
        });
    }

    // Before the engine's step: frees the pieces struck in the last one. What broke a piece shares its
    // speed with it, by their masses; the engine has slowed it already, but for him in flight.
    begin(): void {
        const { monkey, pieces } = this.#options;
        // The engine says nothing when no body touches another.
        this.#met = [];
        for (const [piece, { by, velocity, mass }] of this.#broken) {
            // A listener of the last step may have taken it.
            if (!piece.pinned) {
                continue;
            }
            pieces.free(piece, 'impact');
            const share = mass / (mass + piece.body.mass);
            Body.setVelocity(piece.body, Vector.mult(velocity, share));
            if (by === monkey()?.body) {
                monkey()?.slow(share);
            }
        }
        this.#broken.clear();
    }

    // After it: something held the monkey up. Asked once a step, as the engine says nothing when
    // no body touches another.
    takeSupport(): boolean {
        const supported = this.#supported;
        this.#supported = false;
        return supported;
    }

    // The monkey goes in front of all that holds him, and falls from there. The engine keeps a pair for as
    // long as the two touch: they stay so until they have parted, and every other piece is solid.
    letFall(): void {
        for (const pair of this.#met) {
            pair.isSensor = true;
        }
    }

    // Up there, he steps onto what is a little higher ahead, as the next letter, and goes in front of the
    // rest of what stands in his way: what bears him still does.
    letPast(
        him: Pick<MonkeyBody, 'body' | 'heading' | 'scale' | 'soles'>,
    ): void {
        const { body, heading } = him;
        const ahead = this.#met.filter((pair) => {
            const { position } = pair.bodyA;
            return (
                !this.#holdsUp(pair) &&
                Math.sign(position.x - body.position.x) === heading
            );
        });
        for (const pair of ahead) {
            const step = him.soles.y - pair.bodyA.bounds.min.y;
            if (step > LOW * him.scale) {
                pair.isSensor = true;
            } else if (step > 0) {
                raise(body, step + CLEAR);
            }
        }
    }

    // After it too: something hurt the monkey, which `report` is about to say.
    get hurt(): boolean {
        return this.#monkeyHits.length > 0;
    }

    // After it too: says how hard things were hit.
    report(): void {
        const { events } = this.#options;
        const bumps = this.#bumps;
        this.#bumps = [];
        for (const bump of bumps) {
            events.emit('item.bumped', bump);
        }
        const hits = this.#hits;
        this.#hits = [];
        for (const hit of hits) {
            events.emit('item.hit', hit);
        }
        const monkeyHits = this.#monkeyHits;
        this.#monkeyHits = [];
        for (const hit of monkeyHits) {
            events.emit('monkey.hit', hit);
        }
    }

    #collide(pair: Pair): void {
        const { bodyA, bodyB, isSensor } = pair;
        // Pushed ahead of him, a piece goes as fast as he does: that is no shock.
        const speed = Math.min(
            between(bodyA.velocity, bodyB.velocity),
            between(this.#shockBy(bodyA), this.#shockBy(bodyB)),
        );
        const { pieces } = this.#options;
        for (const [self, other] of [
            [bodyA, bodyB],
            [bodyB, bodyA],
        ] as const) {
            const piece = pieces.of(self);
            if (!piece) {
                this.#collideMonkey(self, other, speed, isSensor);
                continue;
            }
            if (piece.pinned) {
                this.#strike(piece, other);
            }
            if (isHardHit(speed)) {
                this.#hits.push({
                    id: piece.id,
                    kind: piece.kind,
                    speed,
                    against: this.#against(other),
                });
            }
        }
    }

    // How fast a body goes, for a shock. Big, the monkey goes faster by himself: what he meets feels it no more.
    #shockBy(body: Body): Point {
        const { hand, monkey } = this.#options;
        const him = monkey();
        const isHis = body === him?.body && body !== hand.body;
        return Vector.div(body.velocity, isHis ? him.effort : 1);
    }

    // Pinned, it does not move: the velocity of what strikes it is that of the shock.
    #strike(piece: Piece, by: Body): void {
        const velocity = this.#shockBy(by);
        const shock = shockOf(velocity);
        if (shock === 'break') {
            this.#broken.set(piece, { by, velocity, mass: by.mass });
        } else if (shock === 'bump') {
            const { id, kind } = piece;
            this.#bumps.push({ id, kind, velocity });
        }
    }

    // In the visitor's hand, or in flight, a body goes in front of the page: it strikes the pinned
    // pieces, but none stops it, holds it up or pushes it out, until the two have parted. So does he
    // when one is `put` where he is. Said before the engine solves the pair, or a step late for one
    // that already touched.
    #passInFront(pair: Pair, put = false): void {
        const { hand, monkey } = this.#options;
        const him = monkey();
        if (
            this.#meetsPinned(pair, hand.body) ||
            ((put || him?.aloft === true) && this.#meetsPinned(pair, him?.body))
        ) {
            pair.isSensor = true;
        }
    }

    // One of the two is `body`, and the other a pinned piece.
    #meetsPinned({ bodyA, bodyB }: Pair, body: Body | undefined): boolean {
        const { pieces } = this.#options;
        return (
            (bodyA === body && pieces.of(bodyB)?.pinned === true) ||
            (bodyB === body && pieces.of(bodyA)?.pinned === true)
        );
    }

    // In front of the page, only what he breaks hurts him: the rest stops nothing of him.
    #collideMonkey(
        self: Body,
        other: Body,
        speed: number,
        inFront: boolean,
    ): void {
        const monkey = this.#options.monkey();
        if (
            self !== monkey?.body ||
            (inFront && shockOf(this.#shockBy(self)) !== 'break')
        ) {
            return;
        }
        const against = this.#against(other);
        const solid =
            against === 'floor' ||
            this.#options.pieces.of(other)?.pinned === true;
        // A jump he meant comes down on the floor or on text: that is no fall to be hurt by.
        if (solid && monkey.leaping) {
            return;
        }
        if (hurtsMonkey(speed, solid, monkey.spring)) {
            this.#monkeyHits.push({ speed, against });
        }
    }

    #against(other: Body): HitAgainst {
        const { bombs, monkey, pieces } = this.#options;
        if (pieces.of(other)) {
            return 'piece';
        }
        if (bombs.has(other)) {
            return 'bomb';
        }
        if (other === monkey()?.body) {
            return 'monkey';
        }
        return other.collisionFilter.category === GROUND ? 'floor' : 'wall';
    }

    // A pair's bodyA is the one with the lower id: he is second against pieces and walls, first
    // against a bomb, which is made after him and which he can stand on.
    #holdsUp({ bodyA, bodyB, collision, isSensor }: Pair): boolean {
        const monkey = this.#options.monkey()?.body;
        if (!monkey || isSensor || (bodyA !== monkey && bodyB !== monkey)) {
            return false;
        }
        const other = bodyA === monkey ? bodyB : bodyA;
        return holdsUp(collision.normal.y, other.position.y, monkey.position.y);
    }
}
