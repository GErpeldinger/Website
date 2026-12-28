import { Composite, Engine } from 'matter-js';
import type { ClockView } from '../clock/clock';
import type { EventBus } from '../events/event_bus';
import type {
    CigaretteLoss,
    ExitSide,
    GameEvents,
    Point,
} from '../events/game_events';
import type { DeliveryPath, HangState } from '../ports/monkey';
import type { LoosePiece, TurnedPiece } from '../ports/monkey_pieces';
import {
    MAX_SPEED,
    MONKEY_WIDTH,
    wallBodies,
    type Bounds,
    type PieceSpec,
} from './bodies';
import { Bombs, type BombView } from './bombs';
import type { CigaretteState, CigaretteView } from './cigarette';
import { Contacts } from './contacts';
import type { Spot } from './delivery';
import { DroppedCigarette } from './dropped_cigarette';
import { hasWayDown } from './footing';
import { Grip } from './grip';
import { CIGARETTE, Hand, MONKEY } from './hand';
import { Ledges } from './ledges';
import { MonkeyBody } from './monkey_body';
import { limitSpeed } from './motion';
import { Pieces, type PieceInfo, type Placement, type Sending } from './pieces';
import {
    LEFT_AFTER,
    WITHHELD_AFTER,
    Stillness,
    exitSide,
    isCalm,
} from './rules';
import { seatsUnder } from './seat';
import { Tornado, type TornadoView } from './tornado';
import { Watch } from './watch';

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
export type {
    Bounds,
    BombView,
    CigaretteState,
    CigaretteView,
    PieceInfo,
    PieceSpec,
    Placement,
    Sending,
    Spot,
    TornadoView,
};

export interface WorldOptions {
    events: EventBus<GameEvents>;
    // The fuses and the tornado run on game time.
    clock: ClockView;
    random: () => number;
    // Reduced motion, or the lite tier: no tornado.
    calm: boolean;
}

// The physics of the page, in one engine: each part has its class, and this one orders the step and
// answers for them all. Matter.js lives in this folder and nowhere else.
export class PhysicsWorld {
    readonly #bounds: Bounds;
    readonly #options: WorldOptions;
    readonly #engine = Engine.create();
    readonly #still = new Stillness(CALM_STEPS);
    readonly #hand: Hand;
    readonly #pieces: Pieces;
    readonly #ledges: Ledges;
    readonly #cigarette: DroppedCigarette;
    readonly #bombs: Bombs;
    readonly #tornado: Tornado;
    readonly #grip: Grip;
    readonly #contacts: Contacts;
    // The monkey out of the page, and his cigarette out of his reach.
    readonly #watches: Watch[];
    #monkey: MonkeyBody | undefined;
    #zero = false;
    #backlog = 0;

    constructor(bounds: Bounds, specs: PieceSpec[], options: WorldOptions) {
        this.#bounds = bounds;
        this.#options = options;
        this.#engine.gravity.y = 1;
        const { clock, events } = options;
        const space = this.#engine.world;
        const shared = { ...options, bounds, space, still: this.#still };
        const monkey = (): MonkeyBody | undefined => this.#monkey;
        this.#hand = new Hand(shared);
        const reachable = { ...shared, hand: this.#hand };
        this.#pieces = new Pieces(specs, reachable);
        this.#ledges = new Ledges(this.#engine, {
            specs,
            pieces: this.#pieces,
        });
        this.#cigarette = new DroppedCigarette({
            ...reachable,
            ledges: this.#ledges,
        });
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
        this.#grip = new Grip({ ...reachable, pieces: this.#pieces, monkey });
        Composite.add(space, wallBodies(bounds));
        this.#contacts = new Contacts(this.#engine, {
            events,
            pieces: this.#pieces,
            bombs: this.#bombs,
            hand: this.#hand,
            monkey,
        });
        this.#watches = [
            new Watch(clock, LEFT_AFTER, () => {
                const side = this.monkeyHeld ? undefined : this.#outside();
                return (
                    side &&
                    ((): void => {
                        events.emit('monkey.left', { side });
                    })
                );
            }),
            new Watch(clock, WITHHELD_AFTER, () =>
                this.cigaretteOutOfReach
                    ? (): void => {
                          events.emit('cig.withheld', undefined);
                      }
                    : undefined,
            ),
        ];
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

    // No jump of his gets it, in the visitor's hand or up on the page.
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
            this.#grip.state !== 'hanging' &&
            !this.#pieces.quivering &&
            !this.#tornado.running &&
            // He falls from the background, or grows back in the hand.
            (this.#monkey === undefined ||
                this.#monkey.away ||
                this.#monkey.size === 1)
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

    // How his hands are: on an edge, looking for one, or how the last time ended.
    get hang(): HangState {
        return this.#grip.state;
    }

    // The point of the page his hands hold.
    get holdAt(): Point | undefined {
        return this.#grip.at;
    }

    // The pieces he can sit on where he stands. None on the floor.
    get seats(): number[] {
        const him = this.#monkey;
        return him?.grounded && !him.onFloor && !this.#zero && this.monkeyFree
            ? seatsUnder(this.#pieces.edges(), him.soles)
            : [];
    }

    // What he stands on is an edge he can hang from, high enough to be worth it, and he would drop.
    get edgeBelow(): boolean {
        return !this.#zero && this.#grip.isOver;
    }

    // He goes down in front of the page, and hangs from the first edge his hands pass, for `ms`.
    hangFor(ms: number): void {
        this.#grip.reach(Math.round(ms / STEP));
        if (this.#monkey?.onFloor === false) {
            this.#monkey.stepInFront();
        }
    }

    // His hands open, or stop looking for an edge, unless the visitor has him: he won't be told then.
    letGoOfEdge(): void {
        if (!this.monkeyHeld) {
            this.#grip.open();
        }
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

    // Those at home that he put back badly.
    turned(): TurnedPiece[] {
        return this.#pieces.turned();
    }

    // The loose pieces the monkey touches on the side of his cigarette. None while the visitor has it.
    inHisWay(): number[] {
        const { monkey } = this;
        const cigarette = this.cigarette();
        return monkey && !monkey.away && cigarette && !this.cigaretteHeld
            ? this.#pieces.beside(
                  monkey.position,
                  Math.sign(cigarette.x - monkey.position.x),
              )
            : [];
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

    // Sends a loose piece, or the one in the monkey's hands, flying home, as told. False if it can't.
    send(id: number, path: DeliveryPath, how?: Sending): boolean {
        return this.#pieces.send(id, path, how);
    }

    // Throws the piece in the monkey's hands into a side of the page, -1 for the left. False if it has
    // no room there.
    plant(id: number, side: -1 | 1): boolean {
        return this.#pieces.plant(id, side, this.#options.random);
    }

    // It stopped on its way home, and waits to be sent on, or for its time.
    astray(id: number): boolean {
        return this.#pieces.astray(id);
    }

    // Turns a taken piece loose where it is, at rest or at this speed.
    letGo(id: number, velocity?: Point): void {
        this.#pieces.letGo(id, velocity);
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
            // It reaches everything real, wherever he is: he floats out to the front.
            this.#monkey?.comeForward();
        }
    }

    // Returns the bomb's id, or undefined when too many are already waiting.
    placeBomb(at: Point): number | undefined {
        return this.#bombs.place(at);
    }

    // False on a calm game, or while one already runs.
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
        for (const watch of this.#watches) {
            watch.stop();
        }
        this.#tornado.end();
        this.setZeroGravity(false);
    }

    // One step of the engine. The order is behaviour: what a listener does at one event decides
    // what the next line finds.
    #advance(): void {
        this.#contacts.begin();
        this.#tornado.blow();
        const held = this.monkeyHeld;
        const monkey = this.#monkey;
        this.#grip.step({
            held: this.#hand.pulling(MONKEY),
            weightless: this.#zero,
            windy: this.#tornado.running,
        });
        if (monkey) {
            monkey.closeIn(this.#zero, this.#fits(monkey));
            monkey.rejoin((pinned) =>
                this.#pieces.overlap(monkey.body, pinned),
            );
            monkey.beforeStep(held, this.#zero);
        }
        // A held piece goes as fast as the pointer, and passes it on.
        for (const body of Composite.allBodies(this.#engine.world)) {
            limitSpeed(body, MAX_SPEED);
        }
        // In zero gravity it floats in front of the page, as nothing there keeps its place.
        this.#ledges.follow(this.#zero ? undefined : this.#cigarette.loose);
        Engine.update(this.#engine, STEP);
        const supported = this.#contacts.takeSupport();
        monkey?.support(supported, supported && this.#traps(monkey));
        // On his feet in front of a piece, he stands among others, which would close in on him.
        if (this.#contacts.takeEnclosed() && !held && monkey?.grounded) {
            monkey.stepInFront();
        }
        const landing = monkey?.afterStep(held);
        // What hurts him knocks him off.
        if (this.#contacts.hurt) {
            this.#grip.slip('hit');
        }
        this.#still.observe(this.#calm());
        this.#contacts.report();
        if (landing) {
            this.#options.events.emit('monkey.landed', landing);
        }
        this.#pieces.deliver(STEP);
        for (const watch of this.#watches) {
            watch.step();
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

    // Up on the page, where he stands is no place to stay.
    #traps({ onFloor, body: { bounds, position } }: MonkeyBody): boolean {
        return (
            !onFloor &&
            !this.#zero &&
            !hasWayDown(position.x, bounds.max.y, this.#pieces.pinnedBoxes())
        );
    }

    #outside(): ExitSide | undefined {
        const monkey = this.#monkey;
        return monkey && exitSide(monkey.position, this.#bounds.width);
    }

    #calm(): boolean {
        const { monkey } = this;
        return (
            !monkey?.trapped &&
            [
                ...(monkey ? [monkey.body] : []),
                ...this.#cigarette.bodies,
                ...this.#pieces.unpinnedBodies,
            ].every((body) => isCalm(body.speed, body.angularSpeed))
        );
    }

    // The Motor hears whether he was thrown or only put down.
    #grabMonkey(at: Point): boolean {
        const monkey = this.#monkey;
        // Flying, he is too fast for the hand.
        if (!monkey || monkey.flying) {
            return false;
        }
        const { events } = this.#options;
        monkey.comeForward();
        this.#hand.take(
            {
                id: MONKEY,
                body: monkey.body,
                maxThrow: MAX_MONKEY_THROW,
                released: (speed, thrown) => {
                    if (thrown) {
                        this.#grip.open();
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
