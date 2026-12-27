import { expect, vi, type Mock } from 'vitest';
import { Clock } from '../../../../assets/game/clock/clock';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type {
    GameEvents,
    Point,
} from '../../../../assets/game/events/game_events';
import type { Appearance } from '../../../../assets/game/look/look';
import { MonkeyMotor } from '../../../../assets/game/motor/monkey_motor';
import { traitsOf } from '../../../../assets/game/physics/kinds';
import type { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import {
    CIGARETTE,
    PhysicsWorld,
    STEP,
    type PieceSpec,
} from '../../../../assets/game/physics/world';
import type { MonkeyRequest } from '../../../../assets/game/ports/monkey';
import type {
    Layer,
    MotorTask,
    Outcome,
} from '../../../../assets/game/ports/motor';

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

// A piece on the floor at 600, to be loosened, and a pinned one up in the page.
export const pieces = [spec(1, 600, 680), spec(2, 200, 300)];
// Where he stands beside piece 1, near enough to take it without a walk.
export const BESIDE = 530;

interface Options {
    specs?: PieceSpec[];
    monkeyAt?: number;
    // The pieces that came loose and rest on the floor.
    loose?: number[];
    mostFlying?: number;
}

interface Scene {
    world: PhysicsWorld;
    monkey: MonkeyBody;
}

export interface Harness {
    motor: MonkeyMotor;
    clock: Clock;
    events: EventBus<GameEvents>;
    readonly world: PhysicsWorld;
    readonly monkey: MonkeyBody;
    wake: Mock;
    // What the Look was told, and the last of it.
    shown: Appearance[];
    last: () => Appearance;
    // One frame, or `count`: the clock, the world's step and the Motor's, as the game runs them.
    frame: (count?: number, elapsed?: number) => void;
    // Game time only, in the chunks the clock accepts.
    wait: (ms: number) => void;
    until: (done: () => boolean, max?: number) => void;
    // One step of the world and no time spent: he has arrived where he already was, and the lift or
    // the toss that follows starts.
    arrive: () => void;
    ask: (
        request: MonkeyRequest,
        layer?: Layer,
    ) => { task: MotorTask; outcomes: Outcome[] };
    // Asks, and runs the frames until it is answered.
    carryOut: (request: MonkeyRequest, max?: number) => Outcome[];
    // Where a piece is.
    at: (id: number) => Point;
    // The payloads of an event, in order.
    heard: (name: keyof GameEvents) => unknown[];
    // The page is measured again: a new world, with him at the same place.
    rebuild: () => void;
}

// A page 1000 px wide whose ground starts at 700: the monkey, a real body in a real world,
// driven by the Motor frame by frame.
export const setup = ({
    specs = [],
    monkeyAt = 300,
    loose = [],
    mostFlying,
}: Options = {}): Harness => {
    const events = new EventBus<GameEvents>();
    const clock = new Clock();
    const log: { name: string; payload: unknown }[] = [];
    events.onAny((name, payload) => {
        log.push({ name, payload });
    });
    const build = (x: number): Scene => {
        const world = new PhysicsWorld({ width: 1000, floor: 700 }, specs, {
            events,
            clock,
            random: (): number => 0.5,
            reducedMotion: false,
        });
        return { world, monkey: world.addMonkey(x) };
    };
    let scene = build(monkeyAt);
    const shown: Appearance[] = [];
    const wake = vi.fn();
    const motor = new MonkeyMotor({
        world: (): PhysicsWorld => scene.world,
        body: (): MonkeyBody => scene.monkey,
        look: {
            show: (appearance): void => {
                shown.push(appearance);
            },
        },
        clock,
        wake,
        mostFlying,
    });
    const frame = (count = 1, elapsed = STEP): void => {
        for (let i = 0; i < count; i++) {
            clock.tick(elapsed);
            scene.world.step(elapsed);
            motor.step(elapsed);
        }
    };
    const until = (done: () => boolean, max = 1200): void => {
        for (let i = 0; i < max && !done(); i++) {
            frame();
        }
    };
    const ask: Harness['ask'] = (request, layer = 'body') => {
        const outcomes: Outcome[] = [];
        const task = motor.perform(
            request,
            (outcome) => {
                outcomes.push(outcome);
            },
            layer,
        );
        return { task, outcomes };
    };
    const at = (id: number): Point => {
        const piece = scene.world.piece(id);
        if (!piece) {
            throw new Error(`There is no piece ${id.toString()}.`);
        }
        return piece.position;
    };
    for (const id of loose) {
        scene.world.grab(id, at(id));
        scene.world.release({ x: 0, y: 0 });
        until(() => scene.world.resting, 600);
    }
    return {
        motor,
        clock,
        events,
        get world(): PhysicsWorld {
            return scene.world;
        },
        get monkey(): MonkeyBody {
            return scene.monkey;
        },
        wake,
        shown,
        last: (): Appearance => {
            const appearance = shown.at(-1);
            if (!appearance) {
                throw new Error('The Look was told nothing.');
            }
            return appearance;
        },
        frame,
        wait: (ms): void => {
            for (let left = ms; left > 0; left -= 250) {
                frame(1, Math.min(250, left));
            }
        },
        until,
        arrive: (): void => {
            motor.step(0);
            scene.world.step(STEP);
            motor.step(0);
        },
        ask,
        carryOut: (request, max): Outcome[] => {
            const { outcomes } = ask(request);
            until(() => outcomes.length > 0, max);
            return outcomes;
        },
        at,
        heard: (name): unknown[] =>
            log
                .filter((event) => event.name === name)
                .map(({ payload }) => payload),
        rebuild: (): void => {
            scene.world.dispose();
            scene = build(scene.monkey.position.x);
        },
    };
};

// He holds piece 1 overhead, near the home it came loose from: (600, 680), unless told otherwise.
export const carrying = (options: Options = {}): Harness => {
    const harness = setup({
        specs: pieces,
        monkeyAt: BESIDE,
        loose: [1],
        ...options,
    });
    const outcomes = harness.carryOut({ type: 'carry', piece: 1 });
    if (outcomes[0] !== 'done') {
        throw new Error('He could not take the piece.');
    }
    return harness;
};

// Piece 1 is held straight above his head.
export const expectOverhead = ({ at, monkey }: Harness): void => {
    expect(at(1).x).toBeCloseTo(monkey.position.x, 0);
    expect(at(1).y).toBeCloseTo(monkey.position.y - 52, 0);
};

// Gravity is off, and piece 1 floats about.
export const floating = (specs: PieceSpec[], monkeyAt?: number): Harness => {
    const harness = setup({ specs, monkeyAt, loose: [1] });
    harness.world.setZeroGravity(true);
    harness.frame(60);
    return harness;
};

// The cigarette he lost, in the visitor's hand at `to`, still.
export const holdCigarette = (
    harness: Harness,
    to: (monkey: MonkeyBody) => Point,
): void => {
    harness.frame(30);
    harness.world.loseCigarette(1, 'hit');
    harness.frame(60);
    const lying = harness.world.cigarette();
    if (!lying) {
        throw new Error('He lost no cigarette.');
    }
    harness.world.grab(CIGARETTE, { x: lying.x, y: lying.y });
    harness.world.drag(to(harness.monkey));
    harness.frame(90);
};
