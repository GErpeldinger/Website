import type {
    Behaviour,
    ContextFields,
} from '../../../../../assets/game/brain/behaviour';
import { Brain } from '../../../../../assets/game/brain/brain';
import { Clock } from '../../../../../assets/game/clock/clock';
import { EventBus } from '../../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../../assets/game/events/game_events';
import { Speaker } from '../../../../../assets/game/lines/speaker';
import { FakeMotor } from '../../../../../assets/game/ports/fake_motor';
import type { MonkeyRequest } from '../../../../../assets/game/ports/monkey';
import type { LoosePiece } from '../../../../../assets/game/ports/monkey_pieces';
import { discover } from '../../../../../assets/game/registry/discover';

export interface Stage {
    brain: Brain<MonkeyRequest>;
    clock: Clock;
    events: EventBus<GameEvents>;
    motor: FakeMotor;
    // The keys of the lines said, and the behaviours' starts and ends (`+id`, `-id:by`), in order.
    log: string[];
    advance: (ms: number) => void;
}

// A loose piece lying at `x`: neither light nor heavy, from straight above, unless told otherwise.
export const piece = (
    id: number,
    x: number,
    over: Partial<LoosePiece> = {},
): LoosePiece => ({
    id,
    x,
    homeX: x,
    letter: false,
    ofName: false,
    light: false,
    heavy: false,
    area: 0,
    round: false,
    onFloor: false,
    calm: true,
    ...over,
});

export const pieces = (...xs: number[]): LoosePiece[] =>
    xs.map((x, id) => piece(id, x));

// A context a test changes between two requests, as the world does.
export type LiveContext = {
    -readonly [Key in keyof ContextFields]?: ContextFields[Key];
};

// The visitor takes a block, which an ordinary line comments on.
export const grabbed: GameEvents['item.grabbed'] = {
    id: 0,
    kind: 'block',
    at: { x: 0, y: 0 },
    ofName: false,
};

export interface StageOptions {
    context?: Partial<ContextFields>;
    random?: () => number;
}

// The monkey's Brain with the given behaviour files (their default exports) on a FakeMotor, as
// the registry would find them, and a book that has a one-line pool for each line key.
export const stage = (
    modules: Record<string, unknown>,
    { context = {}, random = (): number => 0 }: StageOptions = {},
): Stage => {
    const clock = new Clock({ maxStep: 1_000_000 });
    const events = new EventBus<GameEvents>();
    const motor = new FakeMotor();
    const log: string[] = [];
    events.on('line.said', ({ key }) => {
        log.push(key);
    });
    events.on('behaviour.started', ({ id }) => {
        log.push(`+${id}`);
    });
    events.on('behaviour.ended', ({ id, by }) => {
        log.push(`-${id}:${by}`);
    });
    const behaviours = discover(
        Object.fromEntries(
            Object.entries(modules).map(([name, module]) => [
                `../activities/monkey/${name}.ts`,
                { default: module },
            ]),
        ),
    ) as Behaviour<MonkeyRequest>[];
    const keys = behaviours.flatMap(({ lines = [] }) => lines);
    const brain = new Brain<MonkeyRequest>({
        actor: 'monkey',
        behaviours,
        motor,
        events,
        clock,
        random,
        sources: [(): Partial<ContextFields> => context],
        speaker: new Speaker({
            clock,
            book: {
                locale: 'en',
                pools: Object.fromEntries(keys.map((key) => [key, [key]])),
            },
        }),
        onError: (error): void => {
            throw error instanceof Error ? error : new Error(String(error));
        },
    });
    return {
        brain,
        clock,
        events,
        motor,
        log,
        advance: (ms): void => {
            clock.tick(ms);
        },
    };
};
