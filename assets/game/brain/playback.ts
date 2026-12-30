import type { ClockView } from '../clock/clock';
import type { EndedBy } from '../events/game_events';
import type {
    Layer,
    Motor,
    MotorRequest,
    MotorTask,
    Outcome,
} from '../ports/motor';
import { CutShort } from './cut_short';
import { isWait, type Behaviour, type Run, type Step } from './behaviour';

// Requests may end at once: a loop of them that never waits would go on until the call stack overflows. The most
// a behaviour asks for in one instant is a dozen.
const MOST_AT_ONCE = 100;

export interface PlaybackOptions<Request extends MotorRequest> {
    motor: Motor<Request>;
    clock: ClockView;
    // The behaviour ran out of steps or failed: its owner closes it.
    over(run: Playback<Request>, by: EndedBy, error?: unknown): void;
    // The same while it was suspended, where it already said it was interrupted.
    dropped(run: Playback<Request>): void;
    onError: (error: unknown, source: string) => void;
}

// One behaviour being played: its generator, and the step in flight on the Motor or the clock.
// It knows nothing of the other behaviours: what it gives way to is its owner's business.
export class Playback<Request extends MotorRequest> {
    readonly behaviour: Behaviour<Request>;
    readonly #generator: Run<Request>;
    readonly #layer: Layer;
    readonly #options: PlaybackOptions<Request>;
    // Names the step in flight: a Motor or timer answer for an older one is stale.
    #step = Symbol('step');
    // The step in flight, kept for when the activity is cut short and resumes.
    #current: Step<Request> | undefined;
    #stop: (() => void) | undefined;
    #live = true;
    // How many requests it has made since the game clock last moved.
    #atOnce = 0;
    #askedAt: number | undefined;
    #suspended = false;
    // True while the generator itself runs: it cannot be closed from inside.
    // Stryker disable next-line BooleanLiteral: a generator that has not started has nothing to clean up
    #inside = false;

    constructor(
        behaviour: Behaviour<Request>,
        generator: Run<Request>,
        layer: Layer,
        options: PlaybackOptions<Request>,
    ) {
        this.behaviour = behaviour;
        this.#generator = generator;
        this.#layer = layer;
        this.#options = options;
    }

    // Goes on with a behaviour that was just started or resumed: from its first step, or from the
    // one that was cut short, asked again or lost, as the behaviour says. A listener of the started event may already
    // have taken it over.
    proceed(): void {
        if (!this.#live || this.#suspended) {
            return;
        }
        if (this.#current === undefined) {
            this.#advance();
        } else if (this.behaviour.resumes === 'choosing') {
            this.#move(() => this.#generator.throw(new CutShort()));
        } else {
            this.#perform(this.#current);
        }
    }

    // Stops the step in flight, which `proceed` settles once resumed.
    suspend(): void {
        this.#cancel();
        this.#step = Symbol('step');
        this.#suspended = true;
    }

    resume(): void {
        this.#suspended = false;
    }

    // Stops the step in flight for good. The generator is left to `release`.
    end(): void {
        this.#live = false;
        this.#cancel();
    }

    // Lets the generator run its cleanup, unless it is running: it is released when it yields.
    // A cleanup that throws is reported, not raised.
    release(): void {
        if (this.#inside) {
            return;
        }
        try {
            this.#generator.return();
        } catch (error) {
            this.#options.onError(error, this.behaviour.id);
        }
    }

    #fail(error: unknown): void {
        this.#options.over(this, 'failed', error);
    }

    #isRunaway(): boolean {
        const now = this.#options.clock.now();
        this.#atOnce = now === this.#askedAt ? this.#atOnce + 1 : 1;
        this.#askedAt = now;
        return this.#atOnce > MOST_AT_ONCE;
    }

    #cancel(): void {
        this.#stop?.();
        this.#stop = undefined;
    }

    // Runs the generator to its next step. Any answer to the last one comes in `outcome`.
    #advance(outcome: Outcome = 'done'): void {
        this.#move(() => this.#generator.next(outcome));
    }

    #move(move: () => IteratorResult<Step<Request>, void>): void {
        this.#inside = true;
        let result: IteratorResult<Step<Request>, void>;
        try {
            result = move();
        } catch (error) {
            if (this.#suspended) {
                this.#options.dropped(this);
            } else if (this.#live) {
                this.#fail(error);
                return;
            }
            // Suspended, or ended or cut short while it ran: it already ended once, say nothing more.
            this.#options.onError(error, this.behaviour.id);
            return;
        } finally {
            this.#inside = false;
        }
        if (!this.#live) {
            // Ended or taken over while it ran: it could not be closed from inside.
            this.release();
            return;
        }
        if (result.done === true) {
            if (this.#suspended) {
                this.#options.dropped(this);
            } else {
                this.#options.over(this, 'done');
            }
            return;
        }
        this.#current = result.value;
        if (!this.#suspended) {
            this.#perform(result.value);
        }
    }

    #perform(step: Step<Request>): void {
        const token = Symbol('step');
        this.#step = token;
        // An object: the compiler can't see the callback set it.
        const progress = { answered: false };
        const answer = (outcome: Outcome): void => {
            progress.answered = true;
            if (this.#live && this.#step === token) {
                this.#stop = undefined;
                this.#advance(outcome);
            }
        };
        if (isWait(step)) {
            this.#stop = this.#options.clock.after(step.ms, () => {
                answer('done');
            });
            return;
        }
        const { id, kind } = this.behaviour;
        if (kind === 'line') {
            this.#fail(new Error(`The line "${id}" can only wait.`));
            return;
        }
        if (this.#isRunaway()) {
            this.#fail(new Error(`"${id}" never stops asking in one instant.`));
            return;
        }
        let task: MotorTask;
        try {
            task = this.#options.motor.perform(step, answer, this.#layer);
        } catch (error) {
            this.#fail(error);
            return;
        }
        if (this.#live && this.#step === token) {
            this.#stop = (): void => {
                task.cancel();
            };
        } else if (!progress.answered) {
            // The activity was cut while the Motor was starting the request (it emitted an event
            // that started a stronger one): nobody would cancel it any more.
            task.cancel();
        }
    }
}
