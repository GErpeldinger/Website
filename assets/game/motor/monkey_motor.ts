import type { Point } from '../events/game_events';
import type { ClockView } from '../clock/clock';
import type { Appearance } from '../look/look';
import type { MonkeyBody } from '../physics/monkey_body';
import type { PhysicsWorld } from '../physics/world';
import type { Facing, MonkeyRequest } from '../ports/monkey';
import type { Accordion } from '../ports/accordion';
import type { Scenery } from '../ports/scenery';
import type { Layer, Motor, MotorTask, Outcome } from '../ports/motor';
import { appearanceIn } from './appearance';
import { lose } from './cigarette';
import { Hands } from './hands';
import type { Ending, MoveContext } from './move';
import { moveFor } from './moves';
import { Outing } from './outing';
import { Overlays } from './overlays';

export interface MonkeyMotorOptions {
    // The page's physics and the monkey's body in it, asked each time: the world is built again
    // when the page is measured again.
    world: () => PhysicsWorld;
    body: () => MonkeyBody;
    // Draws the pose, the mood and the way he faces.
    look: { show(appearance: Appearance): void };
    clock: ClockView;
    // A request came in outside the game's own events: the loop must run to carry it out.
    wake: () => void;
    // What the background shows, while there is one.
    scenery?: () => Scenery | undefined;
    // The page's row of cards, once he is lent it.
    accordion?: () => Accordion | undefined;
    // How many pieces a weak device can have in the air at once. No limit when not said.
    mostFlying?: number;
}

// A request being carried out: polled each frame until it gives an ending, or waiting on a timer.
interface Task {
    poll?: () => Ending | undefined;
    // What to undo if it is cut short.
    undo: () => void;
    finish: (ending: Ending) => void;
    cancel: () => void;
    // Cut by the next request, which the Brain did not cancel first: the answer it is owed.
    supersede: () => () => void;
}

// Carries out the monkey's requests on his body in the world, and tells the Look what to show:
// the one place that knows both. The body requests run one at a time, the overlays (a flinch, a
// scared face, a line's gesture) on top of them. `step` runs once per frame, after the world's.
export class MonkeyMotor implements Motor<MonkeyRequest> {
    readonly #options: MonkeyMotorOptions;
    readonly #context: MoveContext;
    readonly #overlays: Overlays;
    #task: Task | undefined;
    #elapsed = 0;

    constructor(options: MonkeyMotorOptions) {
        const {
            world,
            body,
            clock,
            scenery = (): undefined => undefined,
            accordion = (): undefined => undefined,
            mostFlying = Infinity,
        } = options;
        this.#options = options;
        this.#context = {
            world,
            body,
            elapsed: (): number => this.#elapsed,
            hands: new Hands(world, body),
            mostFlying,
            outing: new Outing({ body, scenery }),
            accordion,
            stance: {
                pose: 'stand',
                mood: 'calm',
                facing: 'right',
                pace: 'walk',
            },
        };
        this.#overlays = new Overlays(clock, () => {
            this.#show();
        });
    }

    // The pieces in his hands, the bottom one first: a move cut short leaves them overhead.
    get carrying(): readonly number[] {
        return this.#context.hands.pieces;
    }

    // The way he looks, which a behaviour may turn the other way.
    get facing(): Facing {
        return this.#context.stance.facing;
    }

    // He sits on the edge of a piece.
    get perched(): boolean {
        return this.#context.stance.pose === 'perch';
    }

    // He is in the background.
    get away(): boolean {
        return this.#context.outing.away;
    }

    // He is at rest there, no longer on his way.
    get seated(): boolean {
        return this.#context.outing.seated;
    }

    // That point of the page is on something in front of him there.
    hides(at: Point): boolean {
        return this.#context.outing.hides(at);
    }

    // On a roof of the background, where he can sit.
    get onRoof(): boolean {
        const { outing } = this.#context;
        return outing.seated && outing.roof !== undefined;
    }

    // A request that needs a frame each time is pending, or his hands are not down yet: the loop must go on.
    get busy(): boolean {
        const { outing, hands } = this.#context;
        return (
            this.#task?.poll !== undefined || outing.astray || hands.settling
        );
    }

    perform(
        request: MonkeyRequest,
        done: (outcome: Outcome) => void,
        layer: Layer,
    ): MotorTask {
        this.#options.wake();
        return layer === 'overlay'
            ? this.#overlay(request, done)
            : this.#body(request, done);
    }

    step(elapsed: number): void {
        this.#elapsed = elapsed;
        const { world, body, hands, outing, stance } = this.#context;
        outing.follow();
        const { heading, tumbling } = body();
        if (heading !== 0) {
            stance.facing = heading === 1 ? 'right' : 'left';
        }
        // Before the poll: a tween that ends this frame must not answer for a piece that is gone.
        hands.forget();
        if (hands.unsteady && (tumbling || world().monkeyHeld)) {
            this.#spill();
        }
        const task = this.#task;
        const ending = task?.poll?.();
        if (task && ending !== undefined) {
            task.finish(ending);
        }
        // Cut on his way, by what then left him there: he comes back by himself.
        if (!this.#task && outing.astray) {
            this.#body({ type: 'stand' }, () => undefined);
        }
        hands.follow(elapsed);
        this.#show();
    }

    #overlay(
        request: MonkeyRequest,
        done: (outcome: Outcome) => void,
    ): MotorTask {
        const { type } = request;
        if ((type === 'pose' || type === 'mood') && request.ms !== undefined) {
            return this.#overlays.add(
                type === 'pose'
                    ? { pose: request.pose }
                    : { mood: request.mood },
                request.ms,
                () => {
                    done('done');
                },
            );
        }
        if (type === 'watch') {
            const { at, ms } = request;
            return this.#overlays.add({ watch: at ? { at } : {} }, ms, () => {
                done('done');
            });
        }
        if (type === 'duck') {
            return this.#overlays.add(
                { duck: true, mood: 'scared' },
                request.ms,
                () => {
                    done('done');
                },
            );
        }
        // Losing the cigarette is instant, with nothing to end, so a reflex may ask for it.
        if (type === 'lose') {
            const { outcome, after } = lose(this.#context, request.cause);
            done(outcome);
            after();
        } else {
            done('failed');
        }
        return { cancel: (): void => undefined };
    }

    #body(request: MonkeyRequest, done: (outcome: Outcome) => void): MotorTask {
        // A request that comes while another is pending replaces it, and the first is told so.
        const replaced = this.#task?.supersede();
        let open = true;
        const leave = (): void => {
            open = false;
            this.#task = undefined;
            // Whatever ended it, the loose pieces collide with him again (once he is clear).
            this.#options.body().passThrough(false);
        };
        const task: Task = {
            undo: (): void => undefined,
            // A move may emit an event before it ends, on which a listener asks for another: this
            // one is then cut and answered already, and the body is the other's.
            finish: (ending): void => {
                if (!open) {
                    return;
                }
                const { outcome, after } =
                    typeof ending === 'string'
                        ? { outcome: ending, after: undefined }
                        : ending;
                leave();
                this.#show();
                done(outcome);
                after?.();
            },
            cancel: (): void => {
                if (open) {
                    leave();
                    task.undo();
                    this.#show();
                }
            },
            supersede: () => {
                task.cancel();
                return (): void => {
                    done('failed');
                };
            },
        };
        this.#task = task;
        this.#start(request, task);
        this.#show();
        replaced?.();
        return { cancel: task.cancel };
    }

    // May finish the task at once: a request that cannot be carried out says so right away.
    #start(request: MonkeyRequest, task: Task): void {
        const move = moveFor(request, this.#context);
        if (typeof move === 'string' || 'outcome' in move) {
            task.finish(move);
        } else if ('steps' in move) {
            const { steps, cut } = move;
            const poll = (): Ending | undefined => {
                const step = steps.next();
                return step.done ? step.value : undefined;
            };
            task.poll = poll;
            if (cut) {
                task.undo = cut;
            }
            const ending = poll();
            if (ending !== undefined) {
                task.finish(ending);
            }
        } else {
            const { ms, revert } = move;
            const cancel = this.#options.clock.after(ms, () => {
                revert();
                task.finish('done');
            });
            task.undo = (): void => {
                cancel();
                revert();
            };
        }
    }

    // Let go on top of him: solid at once, they would crush or throw him.
    #spill(): void {
        const { body, hands } = this.#context;
        body().passThrough(true);
        hands.drop();
        if (!this.#task) {
            body().passThrough(false);
        }
    }

    #show(): void {
        const { world, body, hands, outing, stance } = this.#context;
        this.#options.look.show(
            appearanceIn({
                stance,
                overlay: this.#overlays.shown,
                body: body(),
                outing,
                held: world().monkeyHeld,
                carrying: hands.pieces.length > 0,
                grasped: hands.grasped,
                cigarette: world().cigaretteState,
                dropped: world().cigarette(),
                hold: world().holdAt,
                climbing: world().climb.shown,
                sink: (): number => world().sinkAt(body().soles),
            }),
        );
    }
}
