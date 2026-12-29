import { Composite, type Body } from 'matter-js';
import type { EventBus } from '../events/event_bus';
import type { CigaretteLoss, GameEvents, Point } from '../events/game_events';
import { isAtArm } from '../ports/monkey_cigarette';
import type { Bounds } from './bodies';
import {
    Cigarette,
    type CigaretteState,
    type CigaretteView,
} from './cigarette';
import { CIGARETTE, type Hand } from './hand';
import type { Ledges } from './ledges';
import { isOnFloor, outOfArm, outOfJump, type Stillness } from './rules';

const MAX_THROW = 30;
// A press this close takes it, whatever lies under the pointer.
const GRAB = 22;

export interface DroppedCigaretteOptions {
    bounds: Bounds;
    events: EventBus<GameEvents>;
    random: () => number;
    space: Composite;
    still: Pick<Stillness, 'disturb'>;
    hand: Pick<Hand, 'holds' | 'open' | 'take'>;
    ledges: Pick<Ledges, 'holder'>;
}

// The monkey's cigarette in the page: it falls from his mouth, the visitor takes it, he finds it
// again and lights it, and each is said.
export class DroppedCigarette {
    readonly #options: DroppedCigaretteOptions;
    readonly #cigarette = new Cigarette();

    constructor(options: DroppedCigaretteOptions) {
        this.#options = options;
    }

    get state(): CigaretteState {
        return this.#cigarette.state;
    }

    // Its body while it is out of his mouth, for what moves everything in the page.
    get bodies(): Body[] {
        const { body } = this.#cigarette;
        return body ? [body] : [];
    }

    // The same, unless the visitor has it: in his hand, it passes in front of the page.
    get loose(): Body | undefined {
        return this.held ? undefined : this.#cigarette.body;
    }

    // The visitor has it in hand.
    get held(): boolean {
        return this.#options.hand.holds(CIGARETTE);
    }

    // The visitor holds it higher than he can jump, or it lies on a piece of the page, in the way of any
    // jump, and he is not up there beside it, his head at `head`. One on a piece that lies on the floor falls
    // once he has thrown that home.
    outOfReach(head: Point | undefined): boolean {
        const view = this.view();
        const { floor } = this.#options.bounds;
        if (view && this.held) {
            return outOfJump(view.y, floor);
        }
        const { holder } = this.#options.ledges;
        return (
            view !== undefined &&
            holder !== undefined &&
            outOfArm(view.y, floor) &&
            !(head && isAtArm(view, head)) &&
            !isOnFloor(holder.body.bounds.max.y, floor)
        );
    }

    // Where it lies, while it does.
    view(): CigaretteView | undefined {
        return this.#cigarette.view();
    }

    // It lies within reach of a press at `at`.
    isNear(at: Point): boolean {
        const view = this.view();
        return (
            view !== undefined &&
            Math.hypot(view.x - at.x, view.y - at.y) <= GRAB
        );
    }

    // Puts it in the visitor's empty hand. False if it does not lie near `at`.
    grab(at: Point): boolean {
        const { body } = this.#cigarette;
        // The grab waits for the pointer to move: it may have rolled away since the press.
        if (!body || !this.isNear(at)) {
            return false;
        }
        const { events, hand } = this.#options;
        // Held by its middle, not by the point pressed: it hangs level from the hand.
        hand.take(
            {
                id: CIGARETTE,
                body,
                maxThrow: MAX_THROW,
                released: () => undefined,
            },
            body.position,
        );
        events.emit('cig.grabbed', { at: { x: at.x, y: at.y } });
        return true;
    }

    // It falls from the mouth of `monkey`, in front of him as he faces `facing`. False if he has
    // none lit.
    lose(monkey: Body, facing: 1 | -1, cause: CigaretteLoss): boolean {
        const { events, random, space, still } = this.#options;
        const body = this.#cigarette.lose(monkey, facing, random);
        if (!body) {
            return false;
        }
        Composite.add(space, body);
        still.disturb();
        events.emit('cig.lost', {
            cause,
            at: { x: body.position.x, y: body.position.y },
        });
        return true;
    }

    // He picks it up (it is in his mouth, unlit), or gives up on it, which says where it lay. The
    // hand that holds it lets go. False if none lies.
    pickUp(discard: boolean): boolean {
        const body = this.#cigarette.take();
        if (!body) {
            return false;
        }
        const { events, hand, space } = this.#options;
        const { held } = this;
        if (held) {
            hand.open();
        }
        Composite.remove(space, body);
        if (discard) {
            events.emit('cig.discarded', {
                at: { x: body.position.x, y: body.position.y },
            });
        } else if (held) {
            events.emit('cig.snatched', undefined);
        }
        return true;
    }

    // He lights the one in his mouth. False if it is not waiting for it.
    light(): boolean {
        if (!this.#cigarette.light()) {
            return false;
        }
        this.#options.events.emit('cig.lit', undefined);
        return true;
    }
}
