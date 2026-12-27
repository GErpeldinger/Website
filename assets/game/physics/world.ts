import { Composite, Engine } from 'matter-js';
import type { ClockView } from '../clock/clock';
import type { EventBus } from '../events/event_bus';
import type {
    CigaretteLoss,
    ExitSide,
    GameEvents,
    Point,
} from '../events/game_events';
import type { DeliveryPath } from '../ports/monkey';
import type { LoosePiece } from '../ports/monkey_pieces';
import {
    MONKEY_WIDTH,
    wallBodies,
    type Bounds,
    type PieceSpec,
} from './bodies';
import { Bombs, type BombView } from './bombs';
import type { CigaretteState, CigaretteView } from './cigarette';
import { Contacts } from './contacts';
import { DroppedCigarette } from './dropped_cigarette';
import { CIGARETTE, Hand, MONKEY } from './hand';
import { MonkeyBody } from './monkey_body';
import { Pieces, type PieceInfo, type Placement } from './pieces';
import {
    LEFT_AFTER,
    WITHHELD_AFTER,
    Stillness,
    exitSide,
    isCalm,
} from './rules';
import { Tornado, type TornadoView } from './tornado';

// The engine runs at a fixed 60 Hz, whatever the display's rate.
export const STEP = 1000 / 60;
// A long frame (a busy tab) owes at most this much time, about 3 steps: the rest is forgotten,
// not replayed.
const MAX_BACKLOG = 50;

const MAX_MONKEY_THROW = 26;
// Weak enough that everything floats for seconds before it reaches the ceiling.
const ZERO_GRAVITY = -0.04;
const CALM_STEPS = 30;

export { CIGARETTE, MONKEY };
export type { Bounds, BombView, PieceInfo, PieceSpec, Placement, TornadoView };

export interface WorldOptions {
    events: EventBus<GameEvents>;
    // The fuses and the tornado run on game time.
    clock: ClockView;
    random: () => number;
    // Off: no tornado.
    reducedMotion: boolean;
}

// The physics of the page: pieces pinned in place until something frees them, a floor, two
// walls and a ceiling, the visitor's hand, bombs, a tornado and zero gravity. Matter.js lives
// here and nowhere else.
export class PhysicsWorld {
    readonly #bounds: Bounds;
    readonly #options: WorldOptions;
    readonly #engine = Engine.create();
    readonly #pieces: Pieces;
    readonly #cigarette: DroppedCigarette;
    readonly #bombs: Bombs;
    readonly #tornado: Tornado;
    readonly #contacts: Contacts;
    readonly #still = new Stillness(CALM_STEPS);
    readonly #hand: Hand;
    #monkey: MonkeyBody | undefined;
    // Cancels the wait that ends in `monkey.left`, while he is out of the page and not held.
    #leaving: (() => void) | undefined;
    // Cancels the wait that ends in `cig.withheld`, while the visitor keeps it out of his reach.
    #withholding: (() => void) | undefined;
    #zero = false;
    #backlog = 0;

    constructor(bounds: Bounds, specs: PieceSpec[], options: WorldOptions) {
        this.#bounds = bounds;
        this.#options = options;
        this.#engine.gravity.y = 1;
        const space = this.#engine.world;
        const shared = { ...options, bounds, space, still: this.#still };
        const monkey = (): MonkeyBody | undefined => this.#monkey;
        this.#hand = new Hand(shared);
        const reachable = { ...shared, hand: this.#hand };
        this.#pieces = new Pieces(specs, reachable);
        this.#cigarette = new DroppedCigarette(reachable);
        this.#bombs = new Bombs({
            ...shared,
            pieces: this.#pieces,
            cigarette: this.#cigarette,
            monkey,
        });
        this.#tornado = new Tornado({
            ...shared,
            pieces: this.#pieces,
            others: [this.#bombs, this.#cigarette],
        });
        Composite.add(space, wallBodies(bounds));
        this.#contacts = new Contacts(this.#engine, {
            events: options.events,
            pieces: this.#pieces,
            bombs: this.#bombs,
            monkey,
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
        return this.#cigarette.held;
    }

    // ... and higher than he can jump.
    get cigaretteOutOfReach(): boolean {
        return this.#cigarette.outOfReach;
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
            this.#bombs.bodies.length === 0 &&
            this.#pieces.flying.length === 0 &&
            !this.#tornado.running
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
        return this.#bombs.views();
    }

    // The cigarette he dropped, where it lies, while it does.
    cigarette(): CigaretteView | undefined {
        return this.#cigarette.view();
    }

    // The running tornado, if any.
    tornado(): TornadoView | undefined {
        return this.#tornado.view();
    }

    // The dropped cigarette lies within reach of a press at `at`.
    cigaretteNear(at: Point): boolean {
        return this.#cigarette.isNear(at);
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
            return this.#cigarette.grab(at);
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
        return (
            this.#monkey !== undefined &&
            this.#cigarette.lose(this.#monkey.body, facing, cause)
        );
    }

    // He picks the dropped cigarette up, or gives up on it (`discard`). False if none lies.
    pickUpCigarette(discard: boolean): boolean {
        return this.#cigarette.pickUp(discard);
    }

    // He lights the cigarette in his mouth. False if it is not waiting for it.
    lightCigarette(): boolean {
        return this.#cigarette.light();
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

    // Returns the bomb's id, or undefined when too many are already waiting.
    placeBomb(at: Point): number | undefined {
        return this.#bombs.place(at);
    }

    // False under reduced motion, or while one already runs.
    startTornado(x: number): boolean {
        return this.#tornado.start(x);
    }

    // The visitor's pointer, which the tornado drifts towards.
    aim(x: number): void {
        this.#tornado.aim(x);
    }

    // The page is measured again: everything pending ends, as if the tornado and the gravity
    // had been switched off.
    dispose(): void {
        this.release({ x: 0, y: 0 });
        this.#bombs.cancel();
        this.#pieces.ground();
        this.#leaving?.();
        this.#leaving = undefined;
        this.#withholding?.();
        this.#withholding = undefined;
        this.#tornado.end();
        this.setZeroGravity(false);
    }

    #advance(): void {
        this.#contacts.begin();
        this.#tornado.blow();
        const held = this.monkeyHeld;
        const monkey = this.#monkey;
        monkey?.closeIn(this.#zero, this.#fits(monkey));
        monkey?.rejoin((pinned) => this.#pieces.overlap(monkey.body, pinned));
        monkey?.beforeStep(held, this.#zero);
        Engine.update(this.#engine, STEP);
        monkey?.support(this.#contacts.takeSupport());
        const landing = monkey?.afterStep(held);
        this.#still.observe(this.#calm());
        this.#contacts.report();
        if (landing) {
            this.#options.events.emit('monkey.landed', landing);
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

    #calm(): boolean {
        const { monkey } = this;
        return [
            ...(monkey ? [monkey.body] : []),
            ...this.#cigarette.bodies,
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
}
