import { Clock } from '../../../../assets/game/clock/clock';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type {
    GameEvents,
    Point,
} from '../../../../assets/game/events/game_events';
import type { Bounds } from '../../../../assets/game/physics/bodies';
import { traitsOf } from '../../../../assets/game/physics/kinds';
import type { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import {
    PhysicsWorld,
    STEP,
    type PieceSpec,
    type Placement,
} from '../../../../assets/game/physics/world';
import { pass } from '../clock/pass';

// A block of 100 by 40 px with its centre at (x, y), unless told otherwise.
export const spec = (
    id: number,
    x: number,
    y: number,
    over: Partial<PieceSpec> = {},
): PieceSpec => ({
    id,
    kind: 'block',
    traits: traitsOf('block', {}),
    x,
    y,
    width: 100,
    height: 40,
    ...over,
});

interface Options {
    specs?: PieceSpec[];
    bounds?: Bounds;
    reducedMotion?: boolean;
    random?: () => number;
}

export interface Harness {
    world: PhysicsWorld;
    clock: Clock;
    bus: EventBus<GameEvents>;
    // `steps` frames of 60 Hz, the clock and the physics together.
    advance: (steps: number) => void;
    // Game time only.
    tickClock: (ms: number) => void;
    // The payloads of the events of that name, oldest first.
    events: <Name extends keyof GameEvents>(name: Name) => GameEvents[Name][];
    log: { name: string; payload: unknown }[];
}

export interface MonkeyHarness extends Harness {
    monkey: MonkeyBody;
}

// A page 1000 px wide whose ground starts at 700, with one block pinned at (500, 300).
export const setup = ({
    specs = [spec(1, 500, 300)],
    bounds = { width: 1000, floor: 700 },
    reducedMotion = false,
    random = (): number => 0.5,
}: Options = {}): Harness => {
    const bus = new EventBus<GameEvents>();
    const clock = new Clock();
    const log: Harness['log'] = [];
    bus.onAny((name, payload) => {
        log.push({ name, payload });
    });
    const world = new PhysicsWorld(bounds, specs, {
        events: bus,
        clock,
        random,
        reducedMotion,
    });
    return {
        world,
        clock,
        bus,
        advance: (steps): void => {
            for (let i = 0; i < steps; i++) {
                clock.tick(STEP);
                world.step(STEP);
            }
        },
        tickClock: (ms): void => {
            pass(clock, ms);
        },
        events: <Name extends keyof GameEvents>(
            name: Name,
        ): GameEvents[Name][] =>
            log
                .filter((entry) => entry.name === name)
                .map(({ payload }) => payload as GameEvents[Name]),
        log,
    };
};

// The same page with no piece but those given, and the monkey standing at `monkeyAt`: his centre
// is at 665.
export const withMonkey = ({
    monkeyAt = 300,
    specs = [],
    ...options
}: Options & { monkeyAt?: number } = {}): MonkeyHarness => {
    const harness = setup({ specs, ...options });
    return { ...harness, monkey: harness.world.addMonkey(monkeyAt) };
};

// The visitor takes a piece by its middle and lets it go, at rest unless told how fast.
export const loosen = (
    world: PhysicsWorld,
    id: number,
    velocity: Point = { x: 0, y: 0 },
): void => {
    world.grab(id, world.piece(id)?.position ?? { x: 0, y: 0 });
    world.release(velocity);
};

export const place = (world: PhysicsWorld, id: number): Placement => {
    const found = world.placements().find((placement) => placement.id === id);
    if (!found) {
        throw new Error(`Piece ${String(id)} is not loose.`);
    }
    return found;
};

// Where the dropped cigarette lies.
export const cigaretteAt = (world: PhysicsWorld): Point => {
    const view = world.cigarette();
    if (!view) {
        throw new Error('No cigarette lies on the page.');
    }
    return { x: view.x, y: view.y };
};

// The monkey dropped his cigarette, and it settled on the floor.
export const withCigarette = (): MonkeyHarness => {
    const harness = withMonkey();
    harness.world.loseCigarette(1, 'hit');
    harness.advance(120);
    return harness;
};
