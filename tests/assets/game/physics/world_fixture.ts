import { Body } from 'matter-js';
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
    CIGARETTE,
    PhysicsWorld,
    STEP,
    type Backdrop,
    type CigaretteView,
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

// A page twice as big, for one who is too: all he does there is the same in his own px.
export const TWICE: Bounds = { width: 2000, floor: 1400, scale: 2 };
export const twice = (specs: PieceSpec[]): PieceSpec[] =>
    specs.map((one) => ({
        ...one,
        x: 2 * one.x,
        y: 2 * one.y,
        width: 2 * one.width,
        height: 2 * one.height,
        ...(one.ink && {
            ink: { top: 2 * one.ink.top, bottom: 2 * one.ink.bottom },
        }),
    }));

// The clock and the bus of a page, and what is heard there.
export interface Page {
    clock: Clock;
    bus: EventBus<GameEvents>;
    // The payloads of the events of that name, oldest first.
    events: <Name extends keyof GameEvents>(name: Name) => GameEvents[Name][];
    log: { name: string; payload: unknown }[];
}

export const openPage = (): Page => {
    const bus = new EventBus<GameEvents>();
    const log: Page['log'] = [];
    bus.onAny((name, payload) => {
        log.push({ name, payload });
    });
    return {
        clock: new Clock(),
        bus,
        events: <Name extends keyof GameEvents>(
            name: Name,
        ): GameEvents[Name][] =>
            log
                .filter((entry) => entry.name === name)
                .map(({ payload }) => payload as GameEvents[Name]),
        log,
    };
};

interface WorldOptions {
    bounds?: Bounds;
    backdrop?: () => Backdrop;
    smoked?: () => CigaretteView | undefined;
    calm?: boolean;
    tall?: boolean;
    random?: () => number;
}

// The pieces on a page 1000 px wide whose ground starts at 700.
export const worldOn = (
    { bus, clock }: Page,
    specs: PieceSpec[],
    {
        bounds = { width: 1000, floor: 700 },
        calm = false,
        tall = true,
        random = (): number => 0.5,
        backdrop,
        smoked,
    }: WorldOptions = {},
): PhysicsWorld =>
    new PhysicsWorld(bounds, specs, {
        events: bus,
        clock,
        random,
        calm,
        tall,
        ...(backdrop && { backdrop }),
        ...(smoked && { smoked }),
    });

interface Options extends WorldOptions {
    specs?: PieceSpec[];
}

export interface Harness extends Page {
    world: PhysicsWorld;
    // `steps` frames of 60 Hz, the clock and the physics together.
    advance: (steps: number) => void;
    // Game time only.
    tickClock: (ms: number) => void;
}

export interface MonkeyHarness extends Harness {
    monkey: MonkeyBody;
}

// The page and its world, with one block pinned at (500, 300).
export const setup = ({
    specs = [spec(1, 500, 300)],
    ...options
}: Options = {}): Harness => {
    const page = openPage();
    const { clock } = page;
    const world = worldOn(page, specs, options);
    return {
        ...page,
        world,
        advance: (steps): void => {
            for (let i = 0; i < steps; i++) {
                clock.tick(STEP);
                world.step(STEP);
            }
        },
        tickClock: (ms): void => {
            pass(clock, ms);
        },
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

// Where a piece is.
export const positionOf = (world: PhysicsWorld, id: number): Point => {
    const piece = world.piece(id);
    if (!piece) {
        throw new Error(`There is no piece ${String(id)}.`);
    }
    return piece.position;
};

// The visitor takes a piece by its middle and lets it go, at rest unless told how fast.
export const loosen = (
    world: PhysicsWorld,
    id: number,
    velocity: Point = { x: 0, y: 0 },
): void => {
    world.grab(id, positionOf(world, id));
    world.release(velocity);
};

// Puts a loose piece somewhere else, turned by `angle`.
export const lay = (
    world: PhysicsWorld,
    id: number,
    at: Point,
    angle?: number,
): void => {
    world.take(id);
    world.carry(id, at, angle);
    world.letGo(id);
};

// Puts him somewhere, still unless told how fast he goes.
export const put = (
    { body }: MonkeyBody,
    at: Point,
    velocity: Point = { x: 0, y: 0 },
): void => {
    Body.setPosition(body, at);
    Body.setVelocity(body, velocity);
};

// Whether he collides with the loose pieces: 8 is their category.
export const solid = ({ body }: MonkeyBody): boolean =>
    ((body.collisionFilter.mask ?? 0) & 8) === 8;

// How far a loose piece is from its home.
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

// The same, and the visitor has it in hand.
export const withCigaretteInHand = (): MonkeyHarness => {
    const harness = withCigarette();
    harness.world.grab(CIGARETTE, cigaretteAt(harness.world));
    return harness;
};
