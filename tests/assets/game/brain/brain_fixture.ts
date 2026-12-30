import { vi, type Mock } from 'vitest';
import {
    wait,
    type Behaviour,
    type ContextSource,
    type Run,
    type Step,
} from '../../../../assets/game/brain/behaviour';
import { Brain } from '../../../../assets/game/brain/brain';
import { Clock } from '../../../../assets/game/clock/clock';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import { Speaker, type LineBook } from '../../../../assets/game/lines/speaker';
import { FakeMotor } from '../../../../assets/game/ports/fake_motor';
import type { Outcome } from '../../../../assets/game/ports/motor';

export interface Walk {
    type: 'walk';
    to: number;
}

export const walk = (to: number): Walk => ({ type: 'walk', to });

export const book: LineBook = {
    locale: 'en',
    pools: { grab: ['Put that back.', 'Hey!'], hurt: ['Ouch!'] },
};

type Script = () => Run<Walk>;

// A behaviour with defaults for everything a test does not care about.
export const behaviour = (
    id: string,
    overrides: Partial<Behaviour<Walk>> = {},
): Behaviour<Walk> => ({
    id,
    actor: 'monkey',
    kind: 'activity',
    priority: 10,
    triggers: ['item.freed'],
    canStart: () => true,
    *run(): Run<Walk> {
        yield walk(1);
    },
    ...overrides,
});

// A run of the given steps; the outcome of each is recorded, and `closed` is called when it ends
// or is cut short.
export const steps = (
    ...requests: Step<Walk>[]
): { run: Script; outcomes: Outcome[]; closed: Mock } => {
    const outcomes: Outcome[] = [];
    const closed = vi.fn();
    return {
        outcomes,
        closed,
        run: function* (): Run<Walk> {
            try {
                for (const request of requests) {
                    outcomes.push(yield request);
                }
            } finally {
                closed();
            }
        },
    };
};

// A run that says a line, which a listener of the bus can react to, then asks for the steps.
export const saying = (
    key: string,
    ...requests: Step<Walk>[]
): Behaviour<Walk>['run'] =>
    function* (_, act): Run<Walk> {
        act.say(key);
        yield* requests;
    };

export const freed = {
    id: 1,
    kind: 'block' as const,
    by: 'impact' as const,
};

type Trigger = 'item.freed' | 'item.dropped' | 'item.grabbed' | 'item.thrown';

const payloads: Pick<GameEvents, Trigger> = {
    'item.freed': freed,
    'item.dropped': { id: 1, kind: 'block' },
    'item.grabbed': { id: 1, kind: 'block', at: { x: 0, y: 0 }, ofName: false },
    'item.thrown': { id: 1, kind: 'block', speed: 1 },
};

// Emits an event the behaviours are triggered by; the tests don't care what it holds.
export const fire = (
    { events }: Pick<Setup, 'events'>,
    name: Trigger = 'item.freed',
): void => {
    events.emit(name, payloads[name]);
};

export interface Setup {
    brain: Brain<Walk>;
    clock: Clock;
    events: EventBus<GameEvents>;
    motor: FakeMotor;
    errors: { id: string | undefined; error: unknown }[];
    // The behaviour events, as `+id`, `-id:by` and `+id (resumed)`; line.said as `"text"`.
    log: string[];
    advance: (ms: number) => void;
}

export interface SetupOptions {
    events?: EventBus<GameEvents>;
    motor?: FakeMotor;
    random?: () => number;
    sources?: ContextSource[];
    voiced?: boolean;
    idleDelay?: number;
}

export const setup = (
    behaviours: Behaviour<Walk>[],
    {
        events = new EventBus<GameEvents>(),
        motor = new FakeMotor(),
        voiced = true,
        ...options
    }: SetupOptions = {},
): Setup => {
    const clock = new Clock({ maxStep: 1_000_000 });
    const errors: Setup['errors'] = [];
    const log: string[] = [];
    events.on('behaviour.started', ({ id, resumed }) => {
        log.push(`+${id}${resumed ? ' (resumed)' : ''}`);
    });
    events.on('behaviour.ended', ({ id, by }) => {
        log.push(`-${id}:${by}`);
    });
    events.on('line.said', ({ text }) => {
        log.push(`"${text}"`);
    });
    const brain = new Brain<Walk>({
        actor: 'monkey',
        behaviours,
        motor,
        events,
        clock,
        random: (): number => 0,
        speaker: voiced ? new Speaker({ book, clock }) : undefined,
        onError: (error, id): void => {
            errors.push({ id, error });
        },
        ...options,
    });
    return {
        brain,
        clock,
        events,
        motor,
        errors,
        log,
        advance: (ms): void => {
            clock.tick(ms);
        },
    };
};

export { wait };
