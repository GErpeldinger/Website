import type { ClockView } from '../clock/clock';
import type { EventBus } from '../events/event_bus';
import type {
    Announcement,
    BehaviourKind,
    EndedBy,
    GameEvents,
} from '../events/game_events';
import type { Speaker } from '../lines/speaker';
import type { Motor, MotorRequest } from '../ports/motor';
import { Backlog } from './backlog';
import type {
    Behaviour,
    Context,
    ContextSource,
    Run,
    Trigger,
    TriggerName,
} from './behaviour';
import { Briefing } from './briefing';
import { checkBehaviours } from './check_behaviours';
import { choose } from './choose';
import { Playback, type PlaybackOptions } from './playback';

export interface BrainOptions<Request extends MotorRequest> {
    actor: string;
    // Every behaviour of this actor, and only these.
    behaviours: readonly Behaviour<Request>[];
    motor: Motor<Request>;
    events: EventBus<GameEvents>;
    clock: ClockView;
    random: () => number;
    // Read at each decision and merged, in order, into the context.
    sources?: readonly ContextSource[];
    // Only an actor with a voice has one; the others cannot say lines.
    speaker?: Speaker;
    // How long the body stays free, in ms of game time, before an ambient behaviour fills it.
    idleDelay?: number;
    // A behaviour that fails must not take the game down: it ends, and this hears why.
    // `source` is the id of the behaviour, or the actor's when it was not a behaviour's own.
    onError: (error: unknown, source: string) => void;
}

export interface BrainSnapshot {
    // The activity or ambient behaviour holding the body.
    body: string | undefined;
    // Reflexes and lines playing.
    overlays: string[];
    // Interrupted activities that will resume, the latest last.
    suspended: string[];
    // Activities waiting for the body, in order.
    waiting: string[];
}

const KINDS: readonly BehaviourKind[] = [
    'reflex',
    'activity',
    'ambient',
    'line',
];

// The mind of one actor: which of its behaviours runs, which waits and which gives way
// (docs/architecture.md, The behaviour engine). It knows its body only as a Motor and its
// voice only as a Speaker, and keeps time on the game clock.
export class Brain<Request extends MotorRequest = MotorRequest> {
    readonly #options: BrainOptions<Request>;
    readonly #behaviours: readonly Behaviour<Request>[];
    readonly #readyAt = new Map<string, number>();
    readonly #overlays = new Set<Playback<Request>>();
    readonly #backlog = new Backlog<Request>();
    readonly #briefing: Briefing;
    readonly #playback: PlaybackOptions<Request>;
    readonly #unsubscribe: (() => void)[] = [];
    #body: Playback<Request> | undefined;
    #cancelIdle: (() => void) | undefined;
    #stopped = false;

    constructor(options: BrainOptions<Request>) {
        this.#options = options;
        this.#behaviours = options.behaviours;
        checkBehaviours(options.actor, options.behaviours);
        this.#briefing = new Briefing({
            ...options,
            said: (line): void => {
                this.#emit('line.said', line);
            },
            emit: (name, payload): void => {
                this.#emit(name, payload);
            },
        });
        this.#playback = {
            ...options,
            over: (run, by, error): void => {
                this.#close(run, by, error);
            },
            dropped: (run): void => {
                this.#backlog.drop(run);
            },
        };
        const names = new Set<TriggerName>(
            options.behaviours.flatMap(({ triggers }) => triggers),
        );
        for (const name of names) {
            this.#unsubscribe.push(
                options.events.on(name, (payload) => {
                    this.#onEvent({ name, payload } as Trigger);
                }),
            );
        }
        this.#scheduleIdle();
    }

    // A waiting activity implies a body that holds it up.
    get busy(): boolean {
        return this.#body !== undefined || this.#overlays.size > 0;
    }

    snapshot(): BrainSnapshot {
        return {
            body: this.#body?.behaviour.id,
            overlays: [...this.#overlays].map(({ behaviour }) => behaviour.id),
            suspended: this.#backlog.suspended,
            waiting: this.#backlog.waiting,
        };
    }

    // Starts a behaviour on its own, whatever its canStart and its cooldown say, and by the
    // usual rules of priority: the director panel's way in. False when nothing started or queued.
    start(id: string): boolean {
        const behaviour = this.#behaviours.find(
            (candidate) => candidate.id === id,
        );
        return (
            !this.#stopped &&
            behaviour !== undefined &&
            !this.#isActive(behaviour) &&
            this.#offer(behaviour, undefined)
        );
    }

    // Ends everything and stops listening. The Brain is not meant to be used after.
    stop(): void {
        this.#stopped = true;
        for (const off of this.#unsubscribe) {
            off();
        }
        this.#cancelIdle?.();
        for (const run of this.#backlog.clear()) {
            run.release();
        }
        for (const run of [this.#body, ...this.#overlays]) {
            if (run) {
                this.#close(run, 'stopped');
            }
        }
    }

    #onEvent(trigger: Trigger): void {
        if (this.#stopped) {
            return;
        }
        const context = this.#briefing.context(trigger);
        for (const kind of KINDS) {
            const picked = choose(
                this.#behaviours.filter(
                    (behaviour) =>
                        behaviour.kind === kind &&
                        behaviour.triggers.includes(trigger.name) &&
                        this.#canBegin(behaviour, context),
                ),
                this.#options.random,
            );
            if (picked) {
                this.#offer(picked, trigger);
            }
        }
    }

    // Not already there (unless it restarts), off cooldown, and willing.
    #canBegin(behaviour: Behaviour<Request>, context: Context): boolean {
        return (
            (this.#restarts(behaviour) || !this.#isActive(behaviour)) &&
            this.#options.clock.now() >=
                (this.#readyAt.get(behaviour.id) ?? 0) &&
            this.#canStart(behaviour, context)
        );
    }

    #restarts(behaviour: Behaviour<Request>): boolean {
        return (
            behaviour.kind === 'reflex' ||
            (behaviour.restarts === true && this.#body?.behaviour === behaviour)
        );
    }

    #canStart(behaviour: Behaviour<Request>, context: Context): boolean {
        try {
            return behaviour.canStart(context);
        } catch (error) {
            this.#options.onError(error, behaviour.id);
            return false;
        }
    }

    #isActive({ id }: Behaviour<Request>): boolean {
        return (
            [this.#body, ...this.#overlays].some(
                (run) => run?.behaviour.id === id,
            ) || this.#backlog.has(id)
        );
    }

    // Applies the rules of the kinds. True when the behaviour started or was queued.
    #offer(
        behaviour: Behaviour<Request>,
        trigger: Trigger | undefined,
    ): boolean {
        const body = this.#body;
        switch (behaviour.kind) {
            case 'reflex':
                // A trigger that fires again restarts the reflex: its overlay is renewed.
                this.#restart(behaviour);
                this.#begin(behaviour, trigger);
                return true;
            case 'line':
                this.#begin(behaviour, trigger);
                return true;
            case 'ambient':
                // It fills idle time only: whatever holds the body is more important, an ambient
                // behaviour of its own weight or more included.
                if (
                    body &&
                    (body.behaviour.kind !== 'ambient' ||
                        behaviour.priority <= body.behaviour.priority)
                ) {
                    return false;
                }
                if (body) {
                    this.#giveWay(body, false);
                }
                this.#begin(behaviour, trigger);
                return true;
            case 'activity':
                if (
                    body &&
                    body.behaviour.kind !== 'ambient' &&
                    body.behaviour !== behaviour
                ) {
                    if (behaviour.priority <= body.behaviour.priority) {
                        this.#backlog.wait({ behaviour, trigger });
                        return true;
                    }
                    this.#giveWay(body, true);
                } else if (body) {
                    this.#giveWay(body, false);
                }
                this.#begin(behaviour, trigger);
                return true;
        }
    }

    #restart({ id }: Behaviour<Request>): void {
        for (const run of this.#overlays) {
            if (run.behaviour.id === id) {
                this.#close(run, 'interrupted');
            }
        }
    }

    // The body is taken from `run`: it is kept to resume only if it asks to and may.
    #giveWay(run: Playback<Request>, mayResume: boolean): void {
        this.#body = undefined;
        if (mayResume && (run.behaviour.resumes ?? false) !== false) {
            run.suspend();
            this.#backlog.suspend(run);
            this.#emit('behaviour.ended', {
                ...this.#identity(run),
                by: 'interrupted',
            });
        } else {
            this.#close(run, 'interrupted');
        }
    }

    #begin(behaviour: Behaviour<Request>, trigger: Trigger | undefined): void {
        const context = this.#briefing.context(trigger);
        const isBody =
            behaviour.kind === 'activity' || behaviour.kind === 'ambient';
        this.#readyAt.set(
            behaviour.id,
            this.#options.clock.now() + (behaviour.cooldown ?? 0),
        );
        let generator: Run<Request>;
        try {
            generator = behaviour.run(
                context,
                this.#briefing.act(behaviour, trigger),
            );
        } catch (error) {
            this.#options.onError(error, behaviour.id);
            if (isBody) {
                this.#next();
            }
            return;
        }
        const run = new Playback(
            behaviour,
            generator,
            isBody ? 'body' : 'overlay',
            this.#playback,
        );
        if (isBody) {
            this.#cancelIdle?.();
            this.#cancelIdle = undefined;
            this.#body = run;
        } else {
            this.#overlays.add(run);
        }
        this.#emit('behaviour.started', {
            ...this.#identity(run),
            resumed: false,
        });
        run.proceed();
    }

    #resume(run: Playback<Request>): void {
        run.resume();
        this.#cancelIdle?.();
        this.#cancelIdle = undefined;
        this.#body = run;
        this.#emit('behaviour.started', {
            ...this.#identity(run),
            resumed: true,
        });
        run.proceed();
    }

    // The behaviour is over: `by` says how. If it held the body, the next one takes it.
    #close(run: Playback<Request>, by: EndedBy, error?: unknown): void {
        run.end();
        this.#overlays.delete(run);
        const wasBody = this.#body === run;
        if (wasBody) {
            this.#body = undefined;
        }
        run.release();
        if (error !== undefined) {
            this.#options.onError(error, run.behaviour.id);
        }
        this.#emit('behaviour.ended', { ...this.#identity(run), by });
        if (wasBody && !this.#stopped) {
            this.#next();
        }
    }

    // The body is free: resume or start the most important of what was interrupted or waiting,
    // else wait for idle time.
    #next(): void {
        const turn = this.#backlog.take(({ behaviour, trigger }) =>
            this.#canStart(behaviour, this.#briefing.context(trigger)),
        );
        if (turn === undefined) {
            this.#scheduleIdle();
        } else if ('run' in turn) {
            this.#resume(turn.run);
        } else {
            this.#begin(turn.waiting.behaviour, turn.waiting.trigger);
        }
    }

    #scheduleIdle(): void {
        this.#cancelIdle?.();
        this.#cancelIdle = this.#options.clock.after(
            this.#options.idleDelay ?? 5000,
            () => {
                this.#cancelIdle = undefined;
                this.#fillIdle();
            },
        );
    }

    #fillIdle(): void {
        const context = this.#briefing.context(undefined);
        const picked = choose(
            this.#behaviours.filter(
                (behaviour) =>
                    behaviour.kind === 'ambient' &&
                    this.#canBegin(behaviour, context),
            ),
            this.#options.random,
        );
        if (picked) {
            this.#begin(picked, undefined);
        } else {
            this.#scheduleIdle();
        }
    }

    #identity(run: Playback<Request>): {
        actor: string;
        id: string;
        kind: BehaviourKind;
    } {
        return {
            actor: this.#options.actor,
            id: run.behaviour.id,
            kind: run.behaviour.kind,
        };
    }

    // An event is the world's business: a listener that throws must not break the Brain.
    #emit<
        Name extends
            | 'behaviour.started'
            | 'behaviour.ended'
            | 'line.said'
            | Announcement,
    >(name: Name, payload: GameEvents[Name]): void {
        try {
            this.#options.events.emit(name, payload);
        } catch (error) {
            this.#options.onError(error, this.#options.actor);
        }
    }
}
