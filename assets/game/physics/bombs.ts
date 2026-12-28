import { Composite, type Body } from 'matter-js';
import type { ClockView } from '../clock/clock';
import type { EventBus } from '../events/event_bus';
import type { GameEvents, Point } from '../events/game_events';
import { bombBody, type Bounds } from './bodies';
import type { DroppedCigarette } from './dropped_cigarette';
import type { MonkeyBody } from './monkey_body';
import { kick } from './motion';
import type { Pieces } from './pieces';
import { blastRadius, type Stillness } from './rules';

const MAX_BOMBS = 5;
const FUSE = 1500;
// The prototype scales the blast's falloff by 0.4 for the cigarette; `kick`'s base push stays.
const CIGARETTE_KICK = 0.4;

// A bomb waiting to blow, as the effects layer draws it. `fuse` is how far it has burnt, 0 to 1.
export interface BombView {
    id: number;
    x: number;
    y: number;
    angle: number;
    fuse: number;
}

export interface BombsOptions {
    bounds: Bounds;
    events: EventBus<GameEvents>;
    clock: ClockView;
    random: () => number;
    space: Composite;
    still: Pick<Stillness, 'disturb'>;
    // What a blast throws, besides the other bombs.
    pieces: Pick<Pieces, 'exposed' | 'loosen'>;
    cigarette: Pick<DroppedCigarette, 'bodies'>;
    monkey: () => MonkeyBody | undefined;
}

interface Bomb {
    id: number;
    body: Body;
    placedAt: number;
    cancelFuse: () => void;
}

// How a blast throws one body: the unit direction away from it, and how near the body is, from 1
// on the blast to 0 at its radius.
interface Push {
    nx: number;
    ny: number;
    near: number;
    distance: number;
}

// One bomb going off: what it reaches, and how it throws it.
class Blast {
    readonly at: Point;
    readonly radius: number;
    readonly #random: () => number;

    constructor(at: Point, pageWidth: number, random: () => number) {
        this.at = at;
        this.radius = blastRadius(pageWidth);
        this.#random = random;
    }

    // The push it gives a body where it is now, or undefined out of its reach, which is `stretch`
    // times its radius.
    reach({ position }: Body, stretch = 1): Push | undefined {
        const dx = position.x - this.at.x;
        const dy = position.y - this.at.y;
        const distance = Math.hypot(dx, dy);
        if (distance > this.radius * stretch) {
            return undefined;
        }
        // A body right on the blast has no direction: it only goes up.
        const d = distance || 1;
        return {
            nx: dx / d,
            ny: dy / d,
            near: 1 - distance / this.radius,
            distance,
        };
    }

    // `strength` is that of the kick, 0 to 1.
    throw(body: Body, { nx, ny, near }: Push, strength = near): void {
        kick(body, nx, ny, strength, this.#random);
    }
}

// The bombs whose fuse burns, and what they do to everything around when they blow.
export class Bombs {
    readonly #options: BombsOptions;
    readonly #bombs = new Map<Body, Bomb>();
    #count = 0;

    constructor(options: BombsOptions) {
        this.#options = options;
    }

    get bodies(): Body[] {
        return [...this.#bombs.keys()];
    }

    has(body: Body): boolean {
        return this.#bombs.has(body);
    }

    views(): BombView[] {
        const now = this.#options.clock.now();
        return [...this.#bombs.values()].map(({ id, body, placedAt }) => ({
            id,
            x: body.position.x,
            y: body.position.y,
            angle: body.angle,
            fuse: Math.min(1, (now - placedAt) / FUSE),
        }));
    }

    // Returns the bomb's id, or undefined when 5 are already waiting. A bomb never starts
    // under the ground.
    place(at: Point): number | undefined {
        if (this.#bombs.size >= MAX_BOMBS) {
            return undefined;
        }
        const { bounds, clock, events, space } = this.#options;
        const body = bombBody(at, bounds.floor);
        Composite.add(space, body);
        const id = ++this.#count;
        this.#bombs.set(body, {
            id,
            body,
            placedAt: clock.now(),
            cancelFuse: clock.after(FUSE, () => {
                this.#explode(id, body);
            }),
        });
        events.emit('bomb.placed', {
            id,
            at: { x: body.position.x, y: body.position.y },
        });
        return id;
    }

    // Puts every fuse out, for a page that is measured again.
    cancel(): void {
        for (const { id, cancelFuse } of this.#bombs.values()) {
            cancelFuse();
            this.#options.events.emit('bomb.cancelled', { id });
        }
        this.#bombs.clear();
    }

    #explode(id: number, body: Body): void {
        const { bounds, cigarette, events, monkey, random, space, still } =
            this.#options;
        this.#bombs.delete(body);
        Composite.remove(space, body);
        const blast = new Blast(
            { x: body.position.x, y: body.position.y },
            bounds.width,
            random,
        );

        const freed = this.#blowPieces(blast);
        for (const other of this.#bombs.keys()) {
            const push = blast.reach(other);
            // A bomb on the blast itself has no direction to be thrown in.
            if (push && push.distance > 1) {
                blast.throw(other, push, push.near / 2);
            }
        }
        for (const lying of cigarette.bodies) {
            const push = blast.reach(lying);
            if (push) {
                blast.throw(lying, push, CIGARETTE_KICK * push.near);
            }
        }
        const him = monkey();
        // The blast reaches him a little further than a piece, and never pushes him gently. Not in
        // the background, which is behind the page.
        const caught =
            him && !him.away ? blast.reach(him.body, 1.15) : undefined;
        if (him && caught) {
            him.struck();
            blast.throw(him.body, caught, Math.max(0.45, caught.near));
        }

        still.disturb();
        const { at, radius } = blast;
        events.emit('bomb.exploded', { id, at, radius, freed });
        if (caught) {
            events.emit('monkey.blasted', { bomb: id });
        }
    }

    // The ids of the pieces it frees from their home.
    #blowPieces(blast: Blast): number[] {
        const { pieces } = this.#options;
        const freed: number[] = [];
        for (const piece of pieces.exposed()) {
            // Before it comes loose: who hears of it may move it.
            const push = blast.reach(piece.body);
            if (!push) {
                continue;
            }
            if (pieces.loosen(piece, 'bomb')) {
                freed.push(piece.id);
            }
            blast.throw(piece.body, push);
        }
        return freed;
    }
}
