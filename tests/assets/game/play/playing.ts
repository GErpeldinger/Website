import { Engine } from '../../../../assets/game/brain/engine';
import { Clock } from '../../../../assets/game/clock/clock';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type {
    GameEvents,
    Point,
} from '../../../../assets/game/events/game_events';
import { senses } from '../../../../assets/game/monkey/senses';
import { MonkeyMotor } from '../../../../assets/game/motor/monkey_motor';
import { scaleOf } from '../../../../assets/game/physics/bodies';
import type { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import {
    CIGARETTE,
    PhysicsWorld,
    SMOKED,
    STEP,
    type Backdrop,
    type Bounds,
    type CigaretteView,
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
import { pageOf, topOf, type Page } from './pages';

export { pageOf, sizes, topOf, type Named } from './pages';

// How long the page waits for a window to keep its size, in steps.
const SETTLES = 12;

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
    // The picture's, which takes the new size before the page is measured again.
    let scale = scaleOf(page.bounds);
    const scenery = (): Scenery | undefined =>
        roofs && {
            names: [],
            scale,
            roofs,
            place: () => undefined,
            hiddenAt: () => [],
        };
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
                accordion: () => undefined,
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
            scale = scaleOf(to.bounds);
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
