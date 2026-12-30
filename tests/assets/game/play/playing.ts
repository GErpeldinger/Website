import { Engine } from '../../../../assets/game/brain/engine';
import { Clock } from '../../../../assets/game/clock/clock';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type {
    GameEvents,
    PieceKind,
    Point,
} from '../../../../assets/game/events/game_events';
import { senses } from '../../../../assets/game/monkey/senses';
import { MonkeyMotor } from '../../../../assets/game/motor/monkey_motor';
import { heightScaleOf, traitsOf } from '../../../../assets/game/physics/kinds';
import type { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import {
    CIGARETTE,
    PhysicsWorld,
    SMOKED,
    STEP,
    type Backdrop,
    type Bounds,
    type CigaretteView,
    type PieceSpec,
} from '../../../../assets/game/physics/world';
import { aim } from '../../../../assets/game/ports/aim';
import { catches } from '../../../../assets/game/ports/catches';
import { chance } from '../../../../assets/game/ports/chance';
import { deviceTier } from '../../../../assets/game/ports/device_tier';
import { mischief } from '../../../../assets/game/ports/mischief';
import type { Pose } from '../../../../assets/game/ports/monkey';
import { monkeyActivity } from '../../../../assets/game/ports/monkey_activity';
import {
    sneezes,
    thefts,
} from '../../../../assets/game/ports/monkey_cigarette';
import { monkeyWreck } from '../../../../assets/game/ports/monkey_wreck';
import { variety } from '../../../../assets/game/ports/variety';
import { visitorPresence } from '../../../../assets/game/ports/visitor';
import type { GameTier } from '../../../../assets/game/tier/tier';
import { registered } from '../../../../assets/game/registry/behaviours';
import type { Scenery } from '../../../../assets/game/ports/scenery';
import measured from './pages.json';
import { pictureOn } from './picture';

// How long the page waits for a window to keep its size, in steps.
const SETTLES = 12;

type Box = readonly [number, number, number, number];

// The French home page as a browser laid it out in some windows: each piece as its kind, its text and what else
// it says of itself, and its box in each window (left, top, width, height). It stands for any page of that kind:
// it needn't follow the real one.
interface Measured {
    pieces: [PieceKind, string, Record<string, string>?][];
    pages: Record<
        string,
        {
            width: number;
            height: number;
            floor: number;
            boxes: Box[];
            board: Box;
            texts: Box[];
        }
    >;
}

const { pieces, pages } = measured as unknown as Measured;
export const sizes = Object.keys(pages);

export interface Named extends PieceSpec {
    text: string;
}

export interface Page {
    bounds: Bounds;
    specs: Named[];
    backdrop: Backdrop;
}

// The page in a window of that size, with the hologram or, where it can't run, the board as a piece.
export const pageOf = (size: string, picture = true): Page => {
    const page = pages[size];
    if (!page) {
        throw new Error(`No page was measured at ${size}.`);
    }
    const { width, height, floor, boxes, board, texts } = page;
    const low =
        width >= 640 && height <= 500 ? { left: 0, right: 0 } : undefined;
    const all = pieces.flatMap(([kind, text, more], index) => {
        const box = boxes[index];
        return box ? [{ kind, text: text || 'the photo', more, box }] : [];
    });
    if (!picture) {
        all.push({ kind: 'block', text: 'the board', more: {}, box: board });
    }
    return {
        bounds: { width, floor },
        specs: all.map(
            ({ kind, text, more = {}, box: [left, top, wide, high] }, id) => ({
                id,
                kind,
                text,
                traits: traitsOf(kind, more),
                x: left + wide / 2,
                y: top + high / 2,
                width: wide,
                height: high * heightScaleOf(kind),
            }),
        ),
        backdrop: {
            ...(picture && pictureOn({ width, height, ground: floor, low })),
            texts: texts.map(([x, y, wide, high]) => ({
                min: { x, y },
                max: { x: x + wide, y: y + high },
            })),
        },
    };
};

// The same numbers for the same seed.
const seeded = (seed: number): (() => number) => {
    let last = seed;
    return () => (last = (last * 48_271) % 2_147_483_647) / 2_147_483_647;
};

// What he can say does not matter here: one line each.
const lines = {
    locale: 'fr',
    pools: Object.fromEntries(
        registered
            .flatMap(({ lines: keys = [] }) => keys)
            .map((key) => [key, ['...']]),
    ),
};

export interface Played {
    page: Page;
    readonly world: PhysicsWorld;
    readonly monkey: MonkeyBody;
    motor: MonkeyMotor;
    // As he is drawn.
    pose: () => Pose | undefined;
    clock: Clock;
    events: EventBus<GameEvents>;
    errors: unknown[];
    // Every event so far, with its payload.
    log: { name: string; payload: unknown }[];
    tick: (steps?: number) => void;
    until: (done: () => boolean, seconds: number) => boolean;
    // The visitor takes something at a point, moves it in so many steps, and lets go, still.
    drag: (
        id: number,
        from: Point,
        to: Point,
        steps: number,
        each?: () => void,
    ) => boolean;
    names: (event: string) => unknown[];
    // The window takes another size: the picture at once, the page a moment later.
    resize: (to: Page) => void;
}

// The whole game but its drawings, without a browser: the page's physics, all of his behaviours and his
// body, a step at a time.
export const playOn = (
    page: Page,
    seed = 1,
    calm = false,
    tier: GameTier = 'full',
): Played => {
    const random = seeded(seed);
    const events = new EventBus<GameEvents>();
    const clock = new Clock();
    const now = (): number => clock.now();
    const log: Played['log'] = [];
    events.onAny((name, payload) => {
        log.push({ name, payload });
    });
    const build = (
        { bounds, specs, backdrop }: Page,
        x: number,
    ): { world: PhysicsWorld; monkey: MonkeyBody; bounds: Bounds } => {
        const world = new PhysicsWorld(bounds, specs, {
            events,
            clock,
            random,
            calm: false,
            tall: !calm,
            backdrop: (): Backdrop => backdrop,
            // At his mouth, whatever he does.
            smoked: (): CigaretteView => ({
                x: monkey.position.x + 17,
                y: monkey.position.y - 2,
                angle: 0,
            }),
        });
        const monkey = world.addMonkey(x);
        return { world, monkey, bounds };
    };
    let scene = build(page, 64);
    let { roofs } = page.backdrop;
    const scenery = (): Scenery | undefined =>
        roofs && { names: [], roofs, place: () => undefined };
    let pose: Pose | undefined;
    const motor = new MonkeyMotor({
        world: (): PhysicsWorld => scene.world,
        body: (): MonkeyBody => scene.monkey,
        look: {
            show: (appearance): void => {
                pose = appearance.pose;
            },
        },
        clock,
        wake: (): void => undefined,
        scenery,
    });
    const listening = [
        monkeyActivity(events, now),
        variety(events, random),
        visitorPresence(events, clock),
        monkeyWreck(events, {
            now,
            away: (): number => scene.world.placements().length,
        }),
        mischief(events, now),
        aim(events),
        catches(events),
        sneezes(events, now, random),
        thefts(events, now),
    ];
    const errors: unknown[] = [];
    const engine = new Engine({
        events,
        clock,
        random,
        behaviours: registered,
        lines,
        sources: [
            (): object => ({ reducedMotion: calm }),
            deviceTier(tier),
            ...senses({
                scene: (): {
                    world: PhysicsWorld;
                    monkey: MonkeyBody;
                    bounds: Bounds;
                } => scene,
                motor: (): MonkeyMotor => motor,
                scenery,
            }),
            ...listening.map(({ source }) => source),
            chance(random),
        ],
        onError: (error): void => {
            errors.push(error);
        },
    });
    engine.attach('monkey', motor, { speaks: true });
    const tick = (steps = 1): void => {
        for (let step = 0; step < steps; step++) {
            clock.tick(STEP);
            scene.world.step(STEP);
            motor.step(STEP);
        }
    };
    tick(30);
    return {
        page,
        get world(): PhysicsWorld {
            return scene.world;
        },
        get monkey(): MonkeyBody {
            return scene.monkey;
        },
        motor,
        pose: (): Pose | undefined => pose,
        clock,
        events,
        errors,
        log,
        tick,
        until: (done, seconds): boolean => {
            for (let step = 0; step < seconds * 60 && !done(); step++) {
                tick();
            }
            return done();
        },
        drag: (id, from, to, steps, each): boolean => {
            const { world } = scene;
            if (!world.grab(id, from)) {
                return false;
            }
            for (let step = 1; step <= steps; step++) {
                const part = step / steps;
                const eased = part * part * (3 - 2 * part);
                world.drag({
                    x: from.x + (to.x - from.x) * eased,
                    y: from.y + (to.y - from.y) * eased,
                });
                tick();
                each?.();
            }
            tick(9);
            world.release({ x: 0, y: 0 });
            return true;
        },
        names: (event) =>
            log
                .filter(({ name }) => name === event)
                .map((each) => each.payload),
        resize: (to): void => {
            ({ roofs } = to.backdrop);
            tick(SETTLES);
            scene.world.dispose();
            scene = build(to, scene.monkey.position.x);
            events.emit('page.measured', undefined);
        },
    };
};

// The visitor takes his cigarette right from him, lit or not, and lets go of it that far from there.
export const rob = ({ monkey, drag }: Played, { x, y }: Point): void => {
    const from = { ...monkey.position };
    if (!drag(SMOKED, from, { x: from.x + x, y: from.y + y }, 30)) {
        throw new Error('He had none.');
    }
};

export const topOf = ({ y, height }: Named): number => y - height / 2;

// He has lost his cigarette, and the visitor lays it on a piece before he gets it back.
export const layOn = (
    size: string,
    id: number,
    { calm = false } = {},
): Played => {
    for (const steps of [40, 25, 60, 20]) {
        const game = playOn(pageOf(size), 7 + id * 31 + steps, calm);
        const piece = game.page.specs[id];
        game.world.loseCigarette(1, 'hit');
        game.tick(18);
        const from = game.world.cigarette();
        if (
            piece &&
            from &&
            game.drag(
                CIGARETTE,
                from,
                { x: piece.x, y: topOf(piece) - 8 },
                steps,
            ) &&
            game.world.cigarette()
        ) {
            return game;
        }
    }
    throw new Error('He got it before the visitor let go of it.');
};
