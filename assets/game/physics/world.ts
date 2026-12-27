import type { Body } from 'matter-js';
import { Composite, Engine, Events, Vector, type Pair } from 'matter-js';
import type { ClockView } from '../clock/clock';
import type { EventBus } from '../events/event_bus';
import type {
    CigaretteLoss,
    ExitSide,
    GameEvents,
    HitAgainst,
    Point,
} from '../events/game_events';
import type { DeliveryPath } from '../ports/monkey';
import type { LoosePiece } from '../ports/monkey_pieces';
import {
    GROUND,
    MONKEY_WIDTH,
    bombBody,
    wallBodies,
    type Bounds,
    type PieceSpec,
} from './bodies';
import {
    Cigarette,
    type CigaretteState,
    type CigaretteView,
} from './cigarette';
import { CIGARETTE, Hand, MONKEY } from './hand';
import { MonkeyBody } from './monkey_body';
import { kick } from './motion';
import { Pieces, type Piece, type PieceInfo, type Placement } from './pieces';
import {
    LEFT_AFTER,
    outOfJump,
    WITHHELD_AFTER,
    Stillness,
    blastRadius,
    exitSide,
    holdsUp,
    hurtsMonkey,
    isCalm,
    isHardHit,
    loosensPinned,
} from './rules';
import { Vortex } from './vortex';

// The engine runs at a fixed 60 Hz, whatever the display's rate.
export const STEP = 1000 / 60;
// A long frame (a busy tab) owes at most this much time, about 3 steps: the rest is forgotten,
// not replayed.
const MAX_BACKLOG = 50;

const MAX_BOMBS = 5;
const FUSE = 1500;
const TORNADO_DURATION = 5200;
const MAX_MONKEY_THROW = 26;
const MAX_CIGARETTE_THROW = 30;
// A press this close to the dropped cigarette takes it, whatever lies under the pointer.
const CIGARETTE_GRAB = 22;
// Weak enough that everything floats for seconds before it reaches the ceiling.
const ZERO_GRAVITY = -0.04;
const CALM_STEPS = 30;
// The prototype scales the blast's falloff by 0.4 for the cigarette; `kick`'s base push stays.
const CIGARETTE_KICK = 0.4;

export { CIGARETTE, MONKEY };
export type { Bounds, PieceInfo, PieceSpec, Placement };

// A bomb waiting to blow, as the effects layer draws it. `fuse` is how far it has burnt, 0 to 1.
export interface BombView {
    id: number;
    x: number;
    y: number;
    angle: number;
    fuse: number;
}

// The tornado's axis and sway, as the effects layer draws it.
export interface TornadoView {
    x: number;
    phase: number;
}

export interface WorldOptions {
    events: EventBus<GameEvents>;
    // The fuses and the tornado run on game time.
    clock: ClockView;
    random: () => number;
    // Off: no tornado.
    reducedMotion: boolean;
}

interface Bomb {
    id: number;
    body: Body;
    placedAt: number;
    cancelFuse: () => void;
}

// How a blast pushes one body: the unit direction away from it, and 0 to 1 by nearness.
interface Blast {
    nx: number;
    ny: number;
    strength: number;
    distance: number;
}

interface Hit {
    piece: Piece;
    speed: number;
    against: HitAgainst;
}

interface MonkeyHit {
    speed: number;
    against: HitAgainst;
}

// The physics of the page: pieces pinned in place until something frees them, a floor, two
// walls and a ceiling, the visitor's hand, bombs, a tornado and zero gravity. Matter.js lives
// here and nowhere else.
export class PhysicsWorld {
    readonly #bounds: Bounds;
    readonly #options: WorldOptions;
    readonly #engine = Engine.create();
    readonly #pieces: Pieces;
    readonly #bombs = new Map<Body, Bomb>();
    readonly #still = new Stillness(CALM_STEPS);
    readonly #hand: Hand;
    readonly #cigarette = new Cigarette();
    // Struck hard enough to come loose: freed at the start of the next step, never mid-collision.
    readonly #loosened = new Set<Piece>();
    // Something held the monkey up during the step, seen by the contacts the engine reports.
    #supported = false;
    #hits: Hit[] = [];
    #monkeyHits: MonkeyHit[] = [];
    #monkey: MonkeyBody | undefined;
    #vortex: { vortex: Vortex; cancelEnd: () => void } | undefined;
    #aim: number | undefined;
    // Cancels the wait that ends in `monkey.left`, while he is out of the page and not held.
    #leaving: (() => void) | undefined;
    // Cancels the wait that ends in `cig.withheld`, while the visitor keeps it out of his reach.
    #withholding: (() => void) | undefined;
    #zero = false;
    #bombCount = 0;
    #backlog = 0;

    constructor(bounds: Bounds, specs: PieceSpec[], options: WorldOptions) {
        this.#bounds = bounds;
        this.#options = options;
        this.#engine.gravity.y = 1;
        const space = this.#engine.world;
        const shared = { ...options, bounds, space, still: this.#still };
        this.#hand = new Hand(shared);
        this.#pieces = new Pieces(specs, { ...shared, hand: this.#hand });
        Composite.add(space, wallBodies(bounds));
        Events.on(this.#engine, 'collisionStart', (event) => {
            for (const pair of event.pairs) {
                this.#collide(pair);
            }
        });
        // A new contact only shows from its second step (its first goes to collisionStart), so
        // standing on a piece is noticed one step late: harmless.
        Events.on(this.#engine, 'collisionActive', (event) => {
            for (const pair of event.pairs) {
                this.#supported ||= this.#holdsUp(pair);
            }
        });
    }

    get holding(): boolean {
        return this.#hand.holding;
    }

    get bounds(): Bounds {
        return this.#bounds;
    }

    // The visitor has the monkey in hand.
    get monkeyHeld(): boolean {
        return this.#hand.holds(MONKEY);
    }

    // The visitor has the dropped cigarette in hand.
    get cigaretteHeld(): boolean {
        return this.#hand.holds(CIGARETTE);
    }

    // ... and higher than he can jump.
    get cigaretteOutOfReach(): boolean {
        const view = this.#cigarette.view();
        return (
            this.cigaretteHeld &&
            view !== undefined &&
            outOfJump(view.y, this.#bounds.floor)
        );
    }

    // The monkey's body, once he is added.
    get monkey(): MonkeyBody | undefined {
        return this.#monkey;
    }

    // He is in the page and the visitor does not have him.
    get monkeyFree(): boolean {
        return !this.monkeyHeld && this.#outside() === undefined;
    }

    // In his mouth, lit; on the floor somewhere; or in his mouth again, waiting for the lighter.
    get cigaretteState(): CigaretteState {
        return this.#cigarette.state;
    }

    // Nothing moves and nothing is pending: the loop can stop until the next input.
    get resting(): boolean {
        return (
            this.#still.holds &&
            !this.#hand.holding &&
            this.#bombs.size === 0 &&
            this.#pieces.flying.length === 0 &&
            this.#vortex === undefined
        );
    }

    step(elapsed: number): void {
        this.#backlog = Math.min(this.#backlog + elapsed, MAX_BACKLOG);
        while (this.#backlog >= STEP) {
            this.#backlog -= STEP;
            this.#advance();
        }
    }

    // Every loose piece's offset from home. A pinned one is not listed: its element is untouched.
    placements(): Placement[] {
        return this.#pieces.placements();
    }

    // Every bomb whose fuse is burning.
    bombs(): BombView[] {
        const now = this.#options.clock.now();
        return [...this.#bombs.values()].map(({ id, body, placedAt }) => ({
            id,
            x: body.position.x,
            y: body.position.y,
            angle: body.angle,
            fuse: Math.min(1, (now - placedAt) / FUSE),
        }));
    }

    // The cigarette he dropped, where it lies, while it does.
    cigarette(): CigaretteView | undefined {
        return this.#cigarette.view();
    }

    // The running tornado, if any.
    tornado(): TornadoView | undefined {
        const running = this.#vortex?.vortex;
        return running && { x: running.x, phase: running.phase };
    }

    // The dropped cigarette lies within reach of a press at `at`.
    cigaretteNear(at: Point): boolean {
        const view = this.#cigarette.view();
        return (
            view !== undefined &&
            Math.hypot(view.x - at.x, view.y - at.y) <= CIGARETTE_GRAB
        );
    }

    // Takes hold of a piece at a point of the page, of the monkey (`MONKEY`) or of the dropped
    // cigarette (`CIGARETTE`). Returns false if it can't be held.
    grab(id: number, at: Point): boolean {
        if (this.#hand.holding) {
            return false;
        }
        if (id === MONKEY) {
            return this.#grabMonkey(at);
        }
        if (id === CIGARETTE) {
            return this.#grabCigarette(at);
        }
        return this.#pieces.grab(id, at);
    }

    // The pointer moved: what is held follows it.
    drag(to: Point): void {
        this.#hand.drag(to);
    }

    // Lets go with the pointer's velocity, in pixels per step.
    release(velocity: Point): void {
        this.#hand.release(velocity);
    }

    // The monkey stands on the floor at `x`, or at the nearest spot his body fits between the walls.
    addMonkey(x: number): MonkeyBody {
        const reach = MONKEY_WIDTH / 2;
        const monkey = new MonkeyBody(
            Math.max(reach, Math.min(this.#bounds.width - reach, x)),
            this.#bounds.floor,
        );
        this.#monkey = monkey;
        Composite.add(this.#engine.world, monkey.body);
        return monkey;
    }

    // His cigarette falls from his mouth, in front of him as he faces `facing`. False if he has
    // none lit, or no body.
    loseCigarette(facing: 1 | -1, cause: CigaretteLoss): boolean {
        const monkey = this.#monkey;
        const body =
            monkey &&
            this.#cigarette.lose(monkey.body, facing, this.#options.random);
        if (!body) {
            return false;
        }
        Composite.add(this.#engine.world, body);
        this.#still.disturb();
        this.#options.events.emit('cig.lost', {
            cause,
            at: { x: body.position.x, y: body.position.y },
        });
        return true;
    }

    // He picks the dropped cigarette up (it is in his mouth, unlit), or gives up on it, which
    // says where it lay. The hand that holds it lets go. False if none lies.
    pickUpCigarette(discard: boolean): boolean {
        const body = this.#cigarette.take();
        if (!body) {
            return false;
        }
        const held = this.cigaretteHeld;
        if (held) {
            this.#hand.open();
        }
        Composite.remove(this.#engine.world, body);
        if (discard) {
            this.#options.events.emit('cig.discarded', {
                at: { x: body.position.x, y: body.position.y },
            });
        } else if (held) {
            this.#options.events.emit('cig.snatched', undefined);
        }
        return true;
    }

    // He lights the cigarette in his mouth. False if it is not waiting for it.
    lightCigarette(): boolean {
        if (!this.#cigarette.light()) {
            return false;
        }
        this.#options.events.emit('cig.lit', undefined);
        return true;
    }

    // Where a piece is, or undefined for an id that is none.
    piece(id: number): PieceInfo | undefined {
        return this.#pieces.info(id);
    }

    // Where every piece is now, whatever it is doing.
    centres(): Point[] {
        return this.#pieces.centres();
    }

    // The loose pieces the monkey could bring home now.
    loose(): LoosePiece[] {
        return this.#pieces.loose();
    }

    // The pieces on their way home by themselves.
    get flying(): number[] {
        return this.#pieces.flying;
    }

    // The visitor has a piece in hand.
    get pieceHeld(): boolean {
        return this.#pieces.held;
    }

    // Every piece is back at home and pinned.
    allHome(): boolean {
        return this.#pieces.allHome;
    }

    // The monkey lifts a loose piece. False if he can't.
    take(id: number): boolean {
        return this.#pieces.take(id);
    }

    // Moves a taken piece, upright unless told how it leans.
    carry(id: number, at: Point, angle?: number): void {
        this.#pieces.carry(id, at, angle);
    }

    // Sends a loose piece, or the one in the monkey's hands, flying home. False if it can't.
    send(id: number, path: DeliveryPath): boolean {
        return this.#pieces.send(id, path);
    }

    // Turns a taken piece loose where it is.
    letGo(id: number): void {
        this.#pieces.letGo(id);
    }

    // Back to its home, pinned again, for the Rebuild.
    restore(id: number): void {
        this.#pieces.restore(id);
    }

    get zeroGravity(): boolean {
        return this.#zero;
    }

    setZeroGravity(on: boolean): void {
        if (on === this.#zero) {
            return;
        }
        this.#zero = on;
        this.#pieces.ground();
        this.#engine.gravity.y = on ? ZERO_GRAVITY : 1;
        this.#still.disturb();
        this.#options.events.emit('gravity.changed', { zero: on });
        if (on) {
            this.#pieces.setAdrift(this.#options.random);
        }
    }

    // Returns the bomb's id, or undefined when 5 are already waiting. A bomb never starts
    // under the ground.
    placeBomb(at: Point): number | undefined {
        if (this.#bombs.size >= MAX_BOMBS) {
            return undefined;
        }
        const body = bombBody(at, this.#bounds.floor);
        Composite.add(this.#engine.world, body);
        const bomb: Bomb = {
            id: ++this.#bombCount,
            body,
            placedAt: this.#options.clock.now(),
            cancelFuse: () => undefined,
        };
        bomb.cancelFuse = this.#options.clock.after(FUSE, () => {
            this.#explode(bomb);
        });
        this.#bombs.set(body, bomb);
        this.#options.events.emit('bomb.placed', {
            id: bomb.id,
            at: { x: body.position.x, y: body.position.y },
        });
        return bomb.id;
    }

    // False under reduced motion, or while one already runs.
    startTornado(x: number): boolean {
        if (this.#options.reducedMotion || this.#vortex) {
            return false;
        }
        const cancelEnd = this.#options.clock.after(TORNADO_DURATION, () => {
            this.#endTornado();
        });
        this.#vortex = {
            vortex: new Vortex(x, this.#bounds.width),
            cancelEnd,
        };
        this.#options.events.emit('tornado.started', { x });
        return true;
    }

    // The tornado drifts towards the visitor's pointer, once it runs: a pointer seen before would
    // pull away one fired from the keyboard.
    aim(x: number): void {
        if (this.#vortex) {
            this.#aim = x;
        }
    }

    // The page is measured again: everything pending ends, as if the tornado and the gravity
    // had been switched off.
    dispose(): void {
        this.release({ x: 0, y: 0 });
        for (const bomb of this.#bombs.values()) {
            bomb.cancelFuse();
            this.#options.events.emit('bomb.cancelled', { id: bomb.id });
        }
        this.#bombs.clear();
        this.#pieces.ground();
        this.#leaving?.();
        this.#leaving = undefined;
        this.#withholding?.();
        this.#withholding = undefined;
        this.#vortex?.cancelEnd();
        this.#endTornado();
        this.setZeroGravity(false);
    }

    #collide({ bodyA, bodyB }: Pair): void {
        const speed = Vector.magnitude(
            Vector.sub(bodyA.velocity, bodyB.velocity),
        );
        for (const [self, other] of [
            [bodyA, bodyB],
            [bodyB, bodyA],
        ] as const) {
            const piece = this.#pieces.of(self);
            if (!piece) {
                this.#collideMonkey(self, other, speed);
                continue;
            }
            if (
                piece.pinned &&
                loosensPinned(other.speed, other === this.#monkey?.body)
            ) {
                this.#loosened.add(piece);
            }
            if (isHardHit(speed)) {
                this.#hits.push({
                    piece,
                    speed,
                    against: this.#against(other),
                });
            }
        }
    }

    #collideMonkey(self: Body, other: Body, speed: number): void {
        if (self !== this.#monkey?.body) {
            return;
        }
        const against = this.#against(other);
        const solid =
            against === 'floor' || this.#pieces.of(other)?.pinned === true;
        // A jump he meant comes down on the floor or on text: that is no fall to be hurt by.
        if (solid && this.#monkey.leaping) {
            return;
        }
        if (hurtsMonkey(speed, solid)) {
            this.#monkeyHits.push({ speed, against });
        }
    }

    #against(other: Body): HitAgainst {
        if (this.#pieces.of(other)) {
            return 'piece';
        }
        if (this.#bombs.has(other)) {
            return 'bomb';
        }
        if (other === this.#monkey?.body) {
            return 'monkey';
        }
        return other.collisionFilter.category === GROUND ? 'floor' : 'wall';
    }

    #advance(): void {
        for (const piece of this.#loosened) {
            this.#pieces.free(piece, 'impact');
        }
        this.#loosened.clear();
        this.#blow();
        const held = this.monkeyHeld;
        const monkey = this.#monkey;
        monkey?.closeIn(this.#zero, this.#fits(monkey));
        monkey?.rejoin((pinned) => this.#pieces.overlap(monkey.body, pinned));
        monkey?.beforeStep(held, this.#zero);
        Engine.update(this.#engine, STEP);
        monkey?.support(this.#supported);
        this.#supported = false;
        const landing = monkey?.afterStep(held);
        this.#still.observe(this.#calm());
        const { events } = this.#options;
        const hits = this.#hits;
        this.#hits = [];
        for (const { piece, speed, against } of hits) {
            events.emit('item.hit', {
                id: piece.id,
                kind: piece.kind,
                speed,
                against,
            });
        }
        const monkeyHits = this.#monkeyHits;
        this.#monkeyHits = [];
        for (const hit of monkeyHits) {
            events.emit('monkey.hit', hit);
        }
        if (landing) {
            events.emit('monkey.landed', landing);
        }
        this.#pieces.deliver(STEP);
        this.#watchExit();
        this.#watchCigarette();
    }

    // Starts the wait for `monkey.left` when he is out of the page and free, and drops it when he
    // is back in or taken, and again each time it ends with him still out. The clock runs it, so
    // the sleeping loop wakes for it.
    #watchExit(): void {
        if (this.#outside() !== undefined && !this.monkeyHeld) {
            this.#leaving ??= this.#options.clock.after(LEFT_AFTER, () => {
                this.#leaving = undefined;
                // The next step starts the wait again if he is still out: whoever heard it may
                // have been busy.
                this.#sayLeft();
            });
        } else {
            this.#leaving?.();
            this.#leaving = undefined;
        }
    }

    // The same wait for `cig.withheld`: within his reach for one step, or let go, it starts over.
    #watchCigarette(): void {
        if (this.cigaretteOutOfReach) {
            this.#withholding ??= this.#options.clock.after(
                WITHHELD_AFTER,
                () => {
                    this.#withholding = undefined;
                    if (this.cigaretteOutOfReach) {
                        this.#options.events.emit('cig.withheld', undefined);
                    }
                },
            );
        } else {
            this.#withholding?.();
            this.#withholding = undefined;
        }
    }

    // His whole body is inside the page: the walls can close on him without pushing him anywhere.
    #fits({ body: { bounds } }: MonkeyBody): boolean {
        return (
            bounds.min.x >= 0 &&
            bounds.max.x <= this.#bounds.width &&
            bounds.min.y >= 0
        );
    }

    #outside(): ExitSide | undefined {
        const monkey = this.#monkey;
        return monkey && exitSide(monkey.position, this.#bounds.width);
    }

    #sayLeft(): void {
        const side = this.#outside();
        if (side !== undefined && !this.monkeyHeld) {
            this.#options.events.emit('monkey.left', { side });
        }
    }

    // A pair's bodyA is the one with the lower id: he is second against pieces and walls, first
    // against a bomb, which is made after him and which he can stand on.
    #holdsUp({ bodyA, bodyB, collision }: Pair): boolean {
        const monkey = this.#monkey?.body;
        if (!monkey || (bodyA !== monkey && bodyB !== monkey)) {
            return false;
        }
        const other = bodyA === monkey ? bodyB : bodyA;
        return holdsUp(collision.normal.y, other.position.y, monkey.position.y);
    }

    #calm(): boolean {
        const monkey = this.#monkey?.body;
        const lying = this.#cigarette.body;
        return [
            ...(monkey ? [monkey] : []),
            ...(lying ? [lying] : []),
            ...this.#pieces.unpinnedBodies,
        ].every((body) => isCalm(body.speed, body.angularSpeed));
    }

    // The Motor hears whether he was thrown or only put down.
    #grabMonkey(at: Point): boolean {
        const monkey = this.#monkey;
        // Flying, he is too fast for the hand.
        if (!monkey || monkey.flying) {
            return false;
        }
        const { events } = this.#options;
        this.#hand.take(
            {
                id: MONKEY,
                body: monkey.body,
                maxThrow: MAX_MONKEY_THROW,
                released: (speed, thrown) => {
                    if (thrown) {
                        events.emit('monkey.thrown', { speed });
                    } else {
                        events.emit('monkey.dropped', undefined);
                    }
                },
            },
            at,
        );
        events.emit('monkey.grabbed', { at: { x: at.x, y: at.y } });
        return true;
    }

    #grabCigarette(at: Point): boolean {
        const { body } = this.#cigarette;
        // On touch the grab comes a long press after the press: it may have rolled away.
        if (!body || !this.cigaretteNear(at)) {
            return false;
        }
        // Held by its middle, not by the point pressed: it hangs level from the hand.
        this.#hand.take(
            {
                id: CIGARETTE,
                body,
                maxThrow: MAX_CIGARETTE_THROW,
                released: () => undefined,
            },
            body.position,
        );
        this.#options.events.emit('cig.grabbed', { at: { x: at.x, y: at.y } });
        return true;
    }

    // One step of the tornado's air on everything in its reach.
    #blow(): void {
        if (!this.#vortex) {
            return;
        }
        const { vortex } = this.#vortex;
        vortex.step(this.#aim);
        for (const piece of this.#pieces.exposed()) {
            if (vortex.reaches(piece.body)) {
                this.#pieces.loosen(piece, 'tornado');
                vortex.pull(piece.body);
            }
        }
        for (const body of [
            ...this.#bombs.keys(),
            ...(this.#cigarette.body ? [this.#cigarette.body] : []),
        ]) {
            if (vortex.reaches(body)) {
                vortex.pull(body);
            }
        }
    }

    #endTornado(): void {
        if (!this.#vortex) {
            return;
        }
        this.#vortex = undefined;
        this.#aim = undefined;
        this.#options.events.emit('tornado.ended', undefined);
    }

    #explode(bomb: Bomb): void {
        const { body } = bomb;
        this.#bombs.delete(body);
        Composite.remove(this.#engine.world, body);
        const at = { x: body.position.x, y: body.position.y };
        const radius = blastRadius(this.#bounds.width);
        const { random } = this.#options;
        const freed: number[] = [];

        for (const piece of this.#pieces.exposed()) {
            const reach = this.#reach(piece.body, at, radius);
            if (!reach) {
                continue;
            }
            if (piece.pinned) {
                freed.push(piece.id);
            }
            this.#pieces.loosen(piece, 'bomb');
            kick(piece.body, reach.nx, reach.ny, reach.strength, random);
        }
        for (const other of this.#bombs.keys()) {
            const reach = this.#reach(other, at, radius);
            // A bomb on the blast itself has no direction to be thrown in.
            if (reach && reach.distance > 1) {
                kick(other, reach.nx, reach.ny, reach.strength / 2, random);
            }
        }

        // A blast kicks the cigarette on the floor, on a weaker falloff than a piece's.
        const lying = this.#cigarette.body;
        const nudge = lying && this.#reach(lying, at, radius);
        if (lying && nudge) {
            kick(
                lying,
                nudge.nx,
                nudge.ny,
                CIGARETTE_KICK * nudge.strength,
                random,
            );
        }

        const monkey = this.#monkey;
        // The blast reaches him a little further than a piece, and never pushes him gently.
        const reached = monkey && this.#reach(monkey.body, at, radius * 1.15);
        if (monkey && reached) {
            monkey.struck();
            kick(
                monkey.body,
                reached.nx,
                reached.ny,
                Math.max(0.45, 1 - reached.distance / radius),
                random,
            );
        }

        this.#still.disturb();
        this.#options.events.emit('bomb.exploded', {
            id: bomb.id,
            at,
            radius,
            freed,
        });
        if (monkey && reached) {
            this.#options.events.emit('monkey.blasted', { bomb: bomb.id });
        }
    }

    // The push a blast gives a body, or undefined when it is out of reach. A body right on the
    // blast's centre has no direction: it is pushed along x.
    #reach(body: Body, at: Point, radius: number): Blast | undefined {
        const dx = body.position.x - at.x;
        const dy = body.position.y - at.y;
        const distance = Math.hypot(dx, dy);
        if (distance > radius) {
            return undefined;
        }
        const d = distance || 1;
        return {
            nx: dx / d,
            ny: dy / d,
            strength: 1 - distance / radius,
            distance,
        };
    }
}
