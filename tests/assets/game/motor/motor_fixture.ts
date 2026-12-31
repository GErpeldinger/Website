import { Body } from 'matter-js';
import { expect, vi, type Mock } from 'vitest';
import type { Clock } from '../../../../assets/game/clock/clock';
import type { EventBus } from '../../../../assets/game/events/event_bus';
import type {
    GameEvents,
    Point,
} from '../../../../assets/game/events/game_events';
import type { Appearance } from '../../../../assets/game/look/look';
import { MonkeyMotor } from '../../../../assets/game/motor/monkey_motor';
import type { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import {
    CIGARETTE,
    STEP,
    type Backdrop,
    type Bounds,
    type PhysicsWorld,
    type PieceSpec,
} from '../../../../assets/game/physics/world';
import type { MonkeyRequest } from '../../../../assets/game/ports/monkey';
import type { Accordion } from '../../../../assets/game/ports/accordion';
import type { Scenery } from '../../../../assets/game/ports/scenery';
import type {
    Layer,
    MotorTask,
    Outcome,
} from '../../../../assets/game/ports/motor';
import {
    cigaretteAt,
    loosen,
    openPage,
    positionOf,
    spec,
    worldOn,
    type Page,
} from '../physics/world_fixture';

export {
    cigaretteAt,
    lay,
    loosen,
    put,
    solid,
    spec,
    TWICE,
    twice,
} from '../physics/world_fixture';

// A piece on the floor at 600, to be loosened, and a pinned one up in the page.
export const pieces = [spec(1, 600, 680), spec(2, 200, 300)];
// Where he stands beside piece 1, near enough to take it without a walk.
export const BESIDE = 530;
// Three pieces in a row on the floor, for a stack.
export const row = [spec(1, 400, 680), spec(2, 500, 680), spec(3, 600, 680)];

interface Options {
    specs?: PieceSpec[];
    bounds?: Bounds;
    monkeyAt?: number;
    // The pieces that came loose and rest on the floor.
    loose?: number[];
    mostFlying?: number;
    // What the background shows at each look.
    scenery?: () => Scenery | undefined;
    backdrop?: () => Backdrop;
    // The row of cards he is lent.
    accordion?: () => Accordion | undefined;
}

interface Scene {
    world: PhysicsWorld;
    monkey: MonkeyBody;
}

interface Asked {
    task: MotorTask;
    outcomes: Outcome[];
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
    ask: (request: MonkeyRequest, layer?: Layer) => Asked;
    // Asks, and runs the frames until it is answered.
    carryOut: (request: MonkeyRequest, max?: number) => Outcome[];
    // Where a piece is.
    at: (id: number) => Point;
    // The payloads of an event, in order.
    heard: Page['events'];
    // The page is measured again: a new world, with him at the same place.
    rebuild: () => void;
}

// The roofs that go with the background, if it has any.
const climbed = (
    backdrop: Options['backdrop'],
    scale = 1,
): Scenery | undefined => {
    const roofs = backdrop?.().roofs;
    return (
        roofs && {
            names: [],
            scale,
            roofs,
            place: () => undefined,
            hiddenAt: () => [],
        }
    );
};

// The monkey, a real body in a real world, driven by the Motor frame by frame.
export const setup = ({
    specs = [],
    bounds,
    monkeyAt = 300,
    loose = [],
    mostFlying,
    scenery,
    backdrop,
    accordion,
}: Options = {}): Harness => {
    const page = openPage();
    const { clock } = page;
    const build = (x: number): Scene => {
        const world = worldOn(page, specs, {
            ...(bounds && { bounds }),
            ...(backdrop && { backdrop }),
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
        scenery:
            scenery ??
            ((): Scenery | undefined => climbed(backdrop, bounds?.scale)),
        accordion,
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
    for (const id of loose) {
        loosen(scene.world, id);
        until(() => scene.world.resting, 600);
    }
    return {
        motor,
        clock,
        events: page.bus,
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
        at: (id): Point => positionOf(scene.world, id),
        heard: page.events,
        rebuild: (): void => {
            scene.world.dispose();
            scene = build(scene.monkey.position.x);
        },
    };
};

// He has been carrying out a request for `frames`.
export const underway = (
    harness: Harness,
    request: MonkeyRequest,
    frames = 0,
): Asked & { harness: Harness } => {
    const asked = harness.ask(request);
    harness.frame(frames);
    return { harness, ...asked };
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

// He is beside piece 1 and has just taken it, with no time spent lifting it yet.
export const lifting = (): ReturnType<typeof underway> => {
    const lift = underway(
        setup({ specs: pieces, monkeyAt: BESIDE, loose: [1] }),
        { type: 'carry', piece: 1 },
    );
    lift.harness.arrive();
    return lift;
};

// He holds piece 1 at `x`, near enough to its home at 600 to throw it there, with no time spent
// throwing it yet.
export const throwing = (x: number): ReturnType<typeof underway> => {
    const harness = carrying();
    Body.setPosition(harness.monkey.body, { x, y: 665 });
    const toss = underway(harness, { type: 'place', piece: 1 });
    harness.arrive();
    return toss;
};

// Which of pieces 1 to 3 he, or a flight home, has taken.
export const taken = ({ world }: Harness): boolean[] =>
    [1, 2, 3].map((id) => world.piece(id)?.taken === true);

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
    harness.world.grab(CIGARETTE, cigaretteAt(harness.world));
    harness.world.drag(to(harness.monkey));
    harness.frame(90);
};
