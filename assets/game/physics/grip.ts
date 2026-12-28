import { Body, Composite, Constraint } from 'matter-js';
import type { EventBus } from '../events/event_bus';
import type { GameEvents, Point } from '../events/game_events';
import type { HangState } from '../ports/monkey';
import { MONKEY_HEIGHT, type Bounds } from './bodies';
import type { Hand } from './hand';
import { nearestHold, type Hold } from './holds';
import type { MonkeyBody } from './monkey_body';
import type { Piece, Pieces } from './pieces';
import { isOnFloor, type Stillness } from './rules';
import { shockOf } from './shock';

// How far his hands are over his middle, both arms straight up: where the art draws them.
const ARMS = 44;
// They close on an edge this near.
const REACH = 16;
// It holds them by a spring, or he would stop dead: this stiff, a hand is never off the edge by more
// than a pixel.
const STIFFNESS = 0.5;
// Of his speed, what is left once caught, then after each step: he swings for about 2 s.
const CAUGHT = 0.4;
const SWUNG = 0.96;
// The turn he takes then, in radians per step: enough for a light swing when he drops straight.
const SWAY = 0.03;
// Fallen with him for this many steps, a piece this slow has landed on something.
const FALL_STEPS = 10;
const LANDED = 2;

export interface GripOptions {
    bounds: Bounds;
    // Where the spring of his hands goes.
    space: Composite;
    events: EventBus<GameEvents>;
    still: Pick<Stillness, 'disturb'>;
    hand: Pick<Hand, 'holds'>;
    pieces: Pick<Pieces, 'edges'>;
    monkey: () => MonkeyBody | undefined;
    // He doesn't swing.
    calm: boolean;
}

// What is around him at this step.
export interface Surroundings {
    // The visitor has him in hand.
    held: boolean;
    weightless: boolean;
    // A tornado runs.
    windy: boolean;
}

interface Held {
    piece: Piece;
    spring: Constraint;
    // How the piece hung as he took it: put straight, or home, it is no longer under his hands.
    hung: Pick<Piece, 'planted' | 'turned'>;
    // The steps he goes on for.
    left: number;
    // Those since it came loose, with him.
    fallen: number;
}

// The monkey's hands on the edge of a piece: a spring from it to them, so that he swings, and goes down
// with a piece that comes loose. His weight never counts, nor does a catch break anything.
export class Grip {
    readonly #options: GripOptions;
    #held: Held | undefined;
    // The steps he will hang for, while his hands look for an edge.
    #wanted: number | undefined;
    #ended: 'done' | 'failed' = 'failed';

    constructor(options: GripOptions) {
        this.#options = options;
    }

    get state(): HangState {
        return this.#held
            ? 'hanging'
            : this.#wanted === undefined
              ? this.#ended
              : 'reaching';
    }

    // Under his soles is an edge to hang from, with room for him under it, and to drop.
    get isOver(): boolean {
        const { bounds, monkey } = this.#options;
        const him = monkey();
        const soles = him && { x: him.position.x, y: him.top + MONKEY_HEIGHT };
        return (
            soles !== undefined &&
            soles.y < bounds.floor - 2 * MONKEY_HEIGHT &&
            this.#near(soles) !== undefined
        );
    }

    // From now on his hands close on the first edge they pass, and hang from it for so many steps.
    reach(steps: number): void {
        this.#wanted = steps;
    }

    // Opens his hands, or gives up looking for an edge.
    open(ended: 'done' | 'failed' = 'done'): void {
        const held = this.#held;
        this.#wanted = undefined;
        this.#ended = ended;
        if (held) {
            this.#held = undefined;
            Composite.remove(this.#options.space, held.spring);
            // He may have hung long enough to be at rest.
            this.#options.still.disturb();
            const him = this.#options.monkey();
            // A blast, or his own flight, may have taken him from there already.
            if (him?.hanging) {
                him.hang(false);
            }
        }
    }

    // Before the engine's step.
    step(around: Surroundings): void {
        const him = this.#options.monkey();
        if (him && this.#held) {
            this.#hang(him, this.#held, around);
        } else if (him && this.#wanted !== undefined) {
            this.#look(him, this.#wanted, around);
        }
    }

    #near(at: Point): Hold<Piece> | undefined {
        const { bounds, pieces } = this.#options;
        return nearestHold(pieces.edges(), at, REACH, bounds.width);
    }

    #look(him: MonkeyBody, steps: number, around: Surroundings): void {
        const { x, y } = him.position;
        const hands = {
            x: x + ARMS * Math.sin(him.angle),
            y: y - ARMS * Math.cos(him.angle),
        };
        // At that speed they can't close: what he strikes breaks, and he goes on.
        const hold =
            around.held ||
            around.weightless ||
            shockOf(him.body.velocity) === 'break'
                ? undefined
                : this.#near(hands);
        if (hold) {
            this.#catch(him, hold, hands, steps);
        } else if (around.held || around.weightless || him.onFloor) {
            this.open('failed');
        }
    }

    // One more contact, never a violent one: the piece gives if he comes fast enough.
    #catch(
        him: MonkeyBody,
        { piece, at }: Hold<Piece>,
        hands: Point,
        left: number,
    ): void {
        const { events, space } = this.#options;
        const { id, kind, body } = piece;
        const velocity = { x: him.body.velocity.x, y: him.body.velocity.y };
        const spring = Constraint.create({
            bodyA: body,
            pointA: { x: at.x - body.position.x, y: at.y - body.position.y },
            bodyB: him.body,
            pointB: {
                x: hands.x - him.position.x,
                y: hands.y - him.position.y,
            },
            stiffness: STIFFNESS,
            length: 0,
        });
        this.#wanted = undefined;
        this.#held = {
            piece,
            spring,
            hung: { planted: piece.planted, turned: piece.turned },
            left,
            fallen: 0,
        };
        Composite.add(space, spring);
        const side = him.heading || 1;
        him.hang(true);
        Body.setVelocity(him.body, {
            x: velocity.x * CAUGHT,
            y: velocity.y * CAUGHT,
        });
        Body.setAngularVelocity(him.body, side * SWAY);
        if (shockOf(velocity) === 'bump') {
            events.emit('item.bumped', { id, kind, velocity });
        }
    }

    #hang(
        him: MonkeyBody,
        held: Held,
        { weightless, windy }: Surroundings,
    ): void {
        const { piece } = held;
        if (
            !him.hanging ||
            piece.taken ||
            weightless ||
            (piece.pinned
                ? this.#hasMoved(held)
                : windy || this.#isShaken(held))
        ) {
            this.open('failed');
        } else if (!piece.pinned) {
            this.#fall(him, held);
        } else if (--held.left < 0) {
            this.open();
        } else {
            this.#swing(him.body);
        }
    }

    // Freed then put back, or straightened, since he took it.
    #hasMoved({ piece, hung, fallen }: Held): boolean {
        return (
            fallen > 0 ||
            piece.planted !== hung.planted ||
            piece.turned !== hung.turned
        );
    }

    // Pulled away as hard as what would break it off.
    #isShaken({ piece }: Held): boolean {
        return shockOf(piece.body.velocity) === 'break';
    }

    // Down with it, until one of them lands. In the visitor's hand it may stay up as long as he likes.
    #fall(him: MonkeyBody, held: Held): void {
        const { bounds, hand } = this.#options;
        const { id, body } = held.piece;
        held.fallen++;
        if (
            him.onFloor ||
            isOnFloor(body.bounds.max.y, bounds.floor) ||
            (!hand.holds(id) && held.fallen > FALL_STEPS && body.speed < LANDED)
        ) {
            this.open('failed');
        }
    }

    #swing(body: Body): void {
        const left = this.#options.calm ? 0 : SWUNG;
        Body.setVelocity(body, {
            x: body.velocity.x * left,
            y: body.velocity.y * left,
        });
        Body.setAngularVelocity(body, body.angularVelocity * left);
        if (this.#options.calm) {
            Body.setAngle(body, 0);
        }
    }
}
