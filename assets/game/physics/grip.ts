import { Body, Composite, Constraint } from 'matter-js';
import type { EventBus } from '../events/event_bus';
import type { GameEvents, Point, SlipCause } from '../events/game_events';
import type { HangState } from '../ports/monkey';
import { MONKEY_HEIGHT, raise, type Bounds } from './bodies';
import type { Hand } from './hand';
import { clamp, isBeyond } from './holds';
import { capSpeed, limitSpeed, tilt } from './motion';
import type { MonkeyBody } from './monkey_body';
import { OwnPage, type Grasped } from './own_page';
import type { Piece, Pieces } from './pieces';
import { Jerk } from './jerk';
import { isOnFloor, type Stillness } from './rules';
import { shockOf } from './shock';
import { Stay } from './stay';
import { ARMS } from './strokes';

// They close on an edge this near. In his own px, as every length here that is not said to be the page's.
const REACH = 16;
// It holds them by a spring, or he would stop dead: this stiff, a hand is never off the edge by more
// than a pixel.
const STIFFNESS = 0.5;
// As he climbs, his own moves carry him: it only ties him to the piece.
const LOOSE = 0.1;
// In the visitor's hand the spring is an arm that stretches, from his middle: it pulls only past its length,
// as hard as that hand does. By his hands, pulled up past the edge, he would turn over around them.
const STRETCH = 0.14;
// Hung there by one point, he would go on turning: of his lean and of his spin, what is left after each step.
const LEANS = 0.9;
const SPINS = 0.7;
// Let go of there, he comes back under his hands by this much a step. All at once, it would fling him.
const REEL = 5;
// Once the visitor's hand has gone this far, his own open, for this many steps. At the speed of a
// violent shock, the piece goes instead.
const PULL = 60;
const TIRED = 60;
// So do they when it stays that far from where he hangs, for this many steps.
const STEADY = 6;
// Pulled off, he springs back into the visitor's hand. While they are that tired he comes to each step no
// faster than this, in px of the page, or he would break what is on his way; the spring then moves him by up to
// twice that.
const SPRUNG = 48;
const SPRING = 15;
// Put down, he goes on for this many steps, unless an edge is this near under his feet.
const MOMENT = 36;
const STANDING = 20;
// With his soles this far under an edge, he is on it all the same. In the hand he sags, and the visitor aims
// at a line of text, under a finger that hides it; when he lets go by himself, he is where he hung.
const AIMED = 20;
const HUNG = 12;
// This near over an edge, on the page, he touches it already, or will at the next step.
const TOUCHING = 2;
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
    pieces: Pick<Pieces, 'edges' | 'free' | 'holds'>;
    monkey: () => MonkeyBody | undefined;
    // He doesn't swing.
    calm: boolean;
}

// What is around him at this step.
export interface Surroundings {
    // The visitor has him in hand, and pulls there.
    held: Point | undefined;
    weightless: boolean;
    // A tornado runs.
    windy: boolean;
}

// Where the visitor's hand was when he first held on, how fast it goes away, and how long it has stayed.
interface Drag {
    from: Point;
    jerk: Jerk;
    stay: Stay;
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
    // He climbs: his hands stay on it, and `climb.ts` moves him.
    climbs: boolean;
    // The visitor has him in hand.
    drag: Drag | undefined;
}

const holdOf = ({ piece, spring }: Held): Point => {
    const { position } = piece.body;
    return {
        x: position.x + spring.pointA.x,
        y: position.y + spring.pointA.y,
    };
};

// From his middle to his hands, over his head.
const armsOf = ({ angle, scale }: MonkeyBody): Point => ({
    x: ARMS * scale * Math.sin(angle),
    y: -ARMS * scale * Math.cos(angle),
});

// The monkey's hands on the edge of a piece: a spring from it to them, so that he swings, and goes down
// with a piece that comes loose. His weight never counts, nor does a catch break anything.
export class Grip {
    readonly #options: GripOptions;
    readonly #page: OwnPage<Piece>;
    #held: Held | undefined;
    // The steps he will hang for, while his hands look for an edge.
    #wanted: number | undefined;
    #ended: 'done' | 'failed' = 'failed';
    #tired = 0;

    constructor(options: GripOptions) {
        this.#options = options;
        this.#page = new OwnPage(options);
    }

    get state(): HangState {
        return this.#held
            ? 'hanging'
            : this.#wanted === undefined
              ? this.#ended
              : 'reaching';
    }

    // The point of the page his hands are on.
    get at(): Point | undefined {
        return this.#held && holdOf(this.#held);
    }

    // Under his soles is an edge to hang from, with room for him under it, and to drop.
    get isOver(): boolean {
        const { bounds, monkey } = this.#options;
        const him = monkey();
        if (!him) {
            return false;
        }
        const { scale } = this.#page;
        const { x, y } = him.soles;
        const drawn = y + this.#page.sinkAt({ x, y }) * scale;
        return (
            y < bounds.floor - 2 * MONKEY_HEIGHT * scale &&
            this.#near({ x, y: drawn }) !== undefined
        );
    }

    // He climbs: his hands are at a point of a piece, his middle at another.
    climb(id: number, at: Point, middle: Point): void {
        const { monkey, pieces } = this.#options;
        const him = monkey();
        const piece = pieces.holds().find((other) => other.id === id);
        if (!him || !piece) {
            return;
        }
        // Stryker disable next-line ConditionalExpression: it would tie the same spring again, for nothing
        if (this.#held?.piece !== piece) {
            this.#untie();
            this.#hold(him, piece, at, 0);
        }
        const held = this.#held;
        if (held) {
            const { position } = piece.body;
            held.climbs = true;
            held.spring.stiffness = LOOSE;
            held.spring.pointA = { x: at.x - position.x, y: at.y - position.y };
            held.spring.pointB = { x: at.x - middle.x, y: at.y - middle.y };
        }
    }

    // His hands go on to something else, and he goes on hanging.
    passOn(): void {
        this.#untie();
    }

    // He climbs no more: he hangs there for a moment.
    settle(): void {
        if (this.#held?.climbs) {
            this.#held.climbs = false;
            this.#held.spring.stiffness = STIFFNESS;
            this.#held.left = MOMENT;
        }
    }

    // The piece his hands are on.
    get holds(): number | undefined {
        return this.#held?.piece.id;
    }

    // It came loose, with him.
    get isLoose(): boolean {
        return this.#held?.piece.pinned === false;
    }

    // From now on his hands close on the first edge they pass, and hang from it for so many steps.
    reach(steps: number): void {
        this.#wanted = steps;
    }

    // Opens his hands, or gives up looking for an edge.
    open(ended: 'done' | 'failed' = 'done'): void {
        this.#wanted = undefined;
        this.#ended = ended;
        if (this.#untie()) {
            // He may have hung long enough to be at rest.
            this.#options.still.disturb();
            const him = this.#options.monkey();
            // A blast, or his own flight, may have taken him from there already.
            if (him?.hanging) {
                him.hang(false);
            }
        }
    }

    #untie(): boolean {
        const held = this.#held;
        this.#held = undefined;
        if (held) {
            Composite.remove(this.#options.space, held.spring);
        }
        return held !== undefined;
    }

    // The visitor lets go of him, gently: at an edge, he stands on it, whatever his hands hold.
    setDown(): void {
        const him = this.#options.monkey();
        if (!him) {
            return;
        }
        // Still turning, as in the hand, he would land on his side and roll off.
        Body.setAngularVelocity(him.body, 0);
        if (this.#page.edgeUnder(him.soles, STANDING, AIMED) !== undefined) {
            this.open();
            this.#land(him, AIMED);
        }
    }

    // Something else than himself opens them.
    slip(cause: SlipCause): void {
        const slipped = this.#held !== undefined;
        this.open('failed');
        if (slipped) {
            this.#tired = TIRED;
            this.#options.events.emit('monkey.slipped', { cause });
        }
    }

    // Before the engine's step.
    step(around: Surroundings): void {
        const him = this.#options.monkey();
        this.#tired--;
        if (!him) {
            return;
        }
        if (this.#held) {
            this.#hang(him, this.#held, around);
        } else if (around.held) {
            this.#wanted = undefined;
            if (this.#tired > SPRUNG) {
                limitSpeed(him.body, SPRING);
            }
            // Still growing back from the background, he has other things to do.
            if (this.#tired < 0 && him.size === 1) {
                this.#look(him, MOMENT, around);
            }
        } else if (this.#wanted !== undefined) {
            this.#look(him, this.#wanted, around);
        }
    }

    #near(at: Point): Grasped<Piece> | undefined {
        return this.#page.holdNear(at, REACH);
    }

    #look(him: MonkeyBody, steps: number, around: Surroundings): void {
        const { x, y } = him.position;
        const arms = armsOf(him);
        const hands = { x: x + arms.x, y: y + arms.y };
        // At that speed they can't close: what he strikes breaks, and he goes on.
        const hold =
            around.weightless || shockOf(him.body.velocity) === 'break'
                ? undefined
                : this.#near(hands);
        if (hold) {
            this.#catch(him, hold, steps, around.held !== undefined);
        } else if (
            around.weightless ||
            him.onFloor ||
            (him.grounded && !him.leaving)
        ) {
            this.open('failed');
        }
    }

    // One more contact, never a violent one: the piece gives if he comes fast enough.
    #catch(
        him: MonkeyBody,
        { piece, at }: Grasped<Piece>,
        left: number,
        dragged: boolean,
    ): void {
        const { events } = this.#options;
        const { id, kind } = piece;
        const velocity = { x: him.body.velocity.x, y: him.body.velocity.y };
        this.#hold(him, piece, at, left);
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
        events.emit('monkey.gripped', { id, by: dragged ? 'drag' : 'fall' });
    }

    // By a spring from there to where his hands are over his head.
    #hold(him: MonkeyBody, piece: Piece, at: Point, left: number): void {
        const { position } = piece.body;
        const spring = Constraint.create({
            bodyA: piece.body,
            pointA: { x: at.x - position.x, y: at.y - position.y },
            bodyB: him.body,
            pointB: armsOf(him),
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
            climbs: false,
            drag: undefined,
        };
        Composite.add(this.#options.space, spring);
    }

    #hang(him: MonkeyBody, held: Held, around: Surroundings): void {
        const { piece } = held;
        if ((held.drag === undefined) !== (around.held === undefined)) {
            this.#tie(him, held, around.held);
        }
        if (!him.hanging) {
            // His own flight is no slip.
            if (him.flying) {
                this.open('failed');
            } else {
                this.slip('blast');
            }
        } else if (
            piece.taken ||
            around.weightless ||
            this.#isGone(held, around)
        ) {
            this.slip('gone');
        } else if (!piece.pinned) {
            this.#fall(him, held);
        } else if (around.held && held.drag) {
            this.#pull(him, held, held.drag, around.held);
        } else if (held.climbs) {
            // `climb.ts` moves him.
        } else if (--held.left < 0) {
            this.open();
            if (!him.leaving) {
                this.#land(him, HUNG);
            }
        } else {
            this.#reel(him, held.spring);
            this.#swing(him.body);
        }
    }

    // At an edge, he is on it: all of him a pixel over it, leaning too, he parts from it and finds it solid.
    #land(him: MonkeyBody, over: number): void {
        const { max } = him.body.bounds;
        const top = this.#page.edgeUnder(
            him.soles,
            (max.y - him.soles.y + TOUCHING) / this.#page.scale,
            over,
        );
        if (top !== undefined) {
            raise(him.body, max.y - top + 1);
        }
    }

    // No longer a hold: under his hands no more, or loose with him in the visitor's hand or in the wind.
    #isGone(held: Held, { held: inHand, windy }: Surroundings): boolean {
        return held.piece.pinned
            ? this.#hasMoved(held)
            : inHand !== undefined || windy || this.#isShaken(held);
    }

    // The visitor has taken him, or let go of him, while he holds on.
    #tie(him: MonkeyBody, held: Held, by: Point | undefined): void {
        const { spring } = held;
        const { x, y } = holdOf(held);
        held.drag = by && {
            from: by,
            jerk: new Jerk(),
            stay: new Stay(),
        };
        spring.length = by ? ARMS * this.#page.scale : 0;
        spring.stiffness = STIFFNESS;
        spring.pointB = by
            ? { x: 0, y: 0 }
            : { x: x - him.position.x, y: y - him.position.y };
        // The engine turns that point with him, from here on (its types leave the field out).
        Object.assign(spring, { angleB: him.body.angle });
    }

    // The visitor pulls him away: his hand slips, or the piece comes off with a jerk.
    #pull(him: MonkeyBody, held: Held, drag: Drag, aim: Point): void {
        const { x, y } = holdOf(held);
        const [arms, far] = [ARMS * this.#page.scale, PULL * this.#page.scale];
        const away = Math.hypot(him.position.x - x, him.position.y - y);
        held.spring.stiffness = STRETCH * clamp(away - arms, 0, 1);
        Body.setAngle(him.body, tilt(him.body.angle) * LEANS);
        Body.setAngularVelocity(him.body, him.body.angularVelocity * SPINS);
        const pull = Math.hypot(aim.x - drag.from.x, aim.y - drag.from.y);
        const jerk = drag.jerk.at(pull);
        drag.stay.at(aim);
        const stays =
            drag.stay.steps >= STEADY &&
            isBeyond(aim, { x, y: y + arms }, far + REACH * this.#page.scale);
        if (pull <= far && !stays) {
            return;
        }
        if (shockOf({ x: jerk, y: 0 }) === 'break') {
            this.#options.pieces.free(held.piece, 'impact');
            this.slip('broke');
        } else {
            this.slip('pulled');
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
        this.#reel(him, held.spring);
        held.fallen++;
        if (
            him.onFloor ||
            isOnFloor(body.bounds.max.y, bounds.floor) ||
            (!hand.holds(id) && held.fallen > FALL_STEPS && body.speed < LANDED)
        ) {
            this.slip('gone');
        }
    }

    // His hands go to where they are over his head, if they held him by another point.
    #reel(him: MonkeyBody, spring: Constraint): void {
        const hands = armsOf(him);
        const { x, y } = spring.pointB;
        const step = capSpeed(
            { x: hands.x - x, y: hands.y - y },
            REEL * this.#page.scale,
        );
        spring.pointB = { x: x + step.x, y: y + step.y };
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
