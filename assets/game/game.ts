import type { Behaviour } from './brain/behaviour';
import { Engine } from './brain/engine';
import { Clock } from './clock/clock';
import { EventBus } from './events/event_bus';
import type { GameEvents, Point, RebuildWish } from './events/game_events';
import { Frame, type FrameEnvironment } from './frame/frame';
import { aimAt, type View } from './input/aim';
import { Input } from './input/input';
import { Quiet } from './input/quiet';
import type { LineBook } from './lines/speaker';
import { Monkey } from './monkey/monkey';
import {
    clearPlacement,
    measureBounds,
    measurePieces,
    measureViewport,
    pieceAt,
    prefersReducedMotion,
    resetPiece,
    scrollOffset,
    setState,
    writePlacements,
    type Measured,
} from './page/page';
import { Blasts } from './page/blasts';
import { Bombs } from './page/bombs';
import { Landings } from './page/landings';
import { LostCigarette } from './page/lost_cigarette';
import { Scorches } from './page/scorches';
import { Shake } from './page/shake';
import { Tornado } from './page/tornado';
import type { Bounds } from './physics/bodies';
import type { MonkeyBody } from './physics/monkey_body';
import { CIGARETTE, MONKEY, PhysicsWorld } from './physics/world';
import { catches } from './ports/catches';
import { chance } from './ports/chance';
import { deviceTier, MOST_FLYING } from './ports/device_tier';
import { mischief } from './ports/mischief';
import { monkeyActivity } from './ports/monkey_activity';
import { monkeyCigarette } from './ports/monkey_cigarette';
import { monkeyPieces } from './ports/monkey_pieces';
import { monkeyWorld } from './ports/monkey_world';
import { monkeyWreck } from './ports/monkey_wreck';
import { variety } from './ports/variety';
import { visitorPresence } from './ports/visitor';
import { registered } from './registry/behaviours';
import type { GameTier } from './tier/tier';

// What the dock, the monkey and the Rebuild call. Positions are page coordinates.
export interface Game {
    readonly events: EventBus<GameEvents>;
    // The actors' Brains: whoever builds an actor's Motor attaches it here.
    readonly engine: Engine;
    // True when the tornado, the shake and the particles are off (reduced motion, or the lite
    // tier): the dock then hides the tornado.
    readonly calm: boolean;
    // Where a tool fired from the keyboard lands: the centre of the piece nearest the middle of
    // `view`, or that middle when none is in it.
    aim(view: View): Point;
    // A bomb falls from `at`, burns its fuse and blows.
    bomb(at: Point): void;
    // A tornado over `at.x`, for a few seconds. None on a calm game (reduced motion or the lite tier).
    tornado(at: Point): void;
    setZeroGravity(on: boolean): void;
    // Moves a piece back to its home and pins it again.
    restore(id: number): void;
    // Wipes the marks bombs left, as the Rebuild does.
    clearScorches(): void;
    // Asks the monkey to carry every broken piece home (`rebuild.requested`), or, if he is
    // already tidying slowly, to hurry. `wish` is the director's: how it should go.
    rebuild(wish?: RebuildWish): void;
    stop(): void;
}

export interface GameOptions {
    // Shared with the other systems; a new bus when omitted.
    events?: EventBus<GameEvents>;
    random?: () => number;
    // The lines of the page's language, as the server rendered them.
    lines: LineBook;
    // What the registry found, unless a test brings its own.
    behaviours?: readonly Behaviour[];
    // `lite` drops the tornado, the shake and the particles, as reduced motion does. Full when
    // omitted.
    tier?: GameTier;
    // Read from the browser when omitted.
    reducedMotion?: boolean;
    frameEnvironment?: FrameEnvironment;
}

// A resize that settles for this long, in ms of game time, measures the page again.
const RESIZE_DELAY = 160;
const MAX_SCORCHES = 12;
const SHAKE = 16;
// Where the monkey first stands on the ground, from the left edge.
const SPAWN_X = 64;
// The visitor's silence, in ms of game time, after which the monkey tidies up on his own.
const QUIET_AFTER = 15_000;

interface Scene {
    world: PhysicsWorld;
    measured: Measured;
    bounds: Bounds;
    monkey: MonkeyBody;
}

// Builds the physics from the page's `data-physics` elements and runs it: the loop, the pointer,
// the effects. `stop` hands the page back as the server rendered it.
export const startGame = (root: HTMLElement, options: GameOptions): Game => {
    const events = options.events ?? new EventBus<GameEvents>();
    const random = options.random ?? Math.random;
    const tier = options.tier ?? 'full';
    const reducedMotion = options.reducedMotion ?? prefersReducedMotion();
    // The effects a weak device can't afford are the ones reduced motion already turns off.
    const calm = reducedMotion || tier === 'lite';
    const clock = new Clock();
    const activity = monkeyActivity(events, () => clock.now());
    const turns = variety(events, random);
    const visitor = visitorPresence(events);
    const wrecks = monkeyWreck(events, {
        now: () => clock.now(),
        away: () => scene.world.placements().length,
    });
    const caught = catches(events);
    const breakage = mischief(events, () => clock.now());
    const cigarette = monkeyCigarette(
        events,
        () => clock.now(),
        random,
        () => ({
            lit: scene.world.cigaretteState === 'lit',
            lying: scene.world.cigarette(),
            held: scene.world.cigaretteHeld,
            outOfReach: scene.world.cigaretteOutOfReach,
        }),
    );
    const engine = new Engine({
        events,
        clock,
        random,
        behaviours: options.behaviours ?? registered,
        lines: options.lines,
        sources: [
            (): { reducedMotion: boolean } => ({ reducedMotion }),
            deviceTier(tier),
            monkeyWorld(() => ({
                pageWidth: scene.bounds.width,
                monkeyX: scene.monkey.position.x,
                monkeyTop: scene.monkey.top,
                onFloor: scene.monkey.onFloor,
                grounded: scene.monkey.grounded,
                free: scene.world.monkeyFree,
                facing: monkey.motor.facing,
                zeroGravity: scene.world.zeroGravity,
            })),
            monkeyPieces(() => ({
                loose: scene.world.loose(),
                flying: scene.world.flying,
                held: scene.world.pieceHeld,
                carrying: monkey.motor.carrying,
            })),
            activity.source,
            turns.source,
            visitor.source,
            wrecks.source,
            breakage.source,
            caught.source,
            cigarette.source,
            chance(random),
        ],
        // A behaviour that fails ends there: the game goes on.
        onError: (error, source): void => {
            console.error(`The behaviour engine failed in ${source}.`, error);
        },
    });
    const abort = new AbortController();
    // Marks go where the shake doesn't reach: it moves the root, and a transform would carry
    // them along. The ground's parent is the scene, whose box starts at the page's origin.
    const stage =
        document.querySelector('[data-ground]')?.parentElement ?? document.body;
    const scorches = new Scorches(stage, MAX_SCORCHES);
    const shake = new Shake(root, random);
    const landings = new Landings(reducedMotion);
    const bombs = new Bombs(stage, calm);
    const lostCigarette = new LostCigarette(stage, calm);
    const tornado = new Tornado(stage, clock, () => scene.bounds.floor);
    const blasts = new Blasts({
        parent: stage,
        clock,
        random,
        reducedMotion: calm,
    });
    let resizing = false;
    let cancelResize: (() => void) | undefined;

    // The monkey stands on the ground at `monkeyX`.
    const build = (monkeyX: number): Scene => {
        const scroll = scrollOffset();
        const measured = measurePieces(root, scroll);
        const bounds = measureBounds(scroll);
        const world = new PhysicsWorld(bounds, measured.specs, {
            events,
            clock,
            random,
            reducedMotion: calm,
        });
        const monkey = world.addMonkey(monkeyX);
        return { world, measured, bounds, monkey };
    };
    let scene = build(SPAWN_X);

    const frame = new Frame({
        clock,
        environment: options.frameEnvironment,
        onFrame: (elapsed): void => {
            scene.world.step(elapsed);
            writePlacements(scene.measured.elements, scene.world.placements());
            bombs.step(scene.world.bombs());
            lostCigarette.step(scene.world.cigarette());
            tornado.step(scene.world.tornado());
            monkey.step(elapsed);
            shake.step(elapsed);
        },
        idle: (): boolean =>
            scene.world.resting &&
            !input.busy &&
            !shake.active &&
            !resizing &&
            !monkey.busy,
    });

    const monkey = new Monkey({
        host: stage,
        world: (): PhysicsWorld => scene.world,
        body: (): MonkeyBody => scene.monkey,
        events,
        clock,
        signal: abort.signal,
        reducedMotion,
        mostFlying: MOST_FLYING[tier],
        viewport: measureViewport,
        wake: (): void => {
            frame.wake();
        },
    });
    engine.attach('monkey', monkey.motor, { speaks: true });
    monkey.step(0);
    // The Brain's idle timer is on the game clock: the loop runs once, then sleeps to that timer.
    frame.wake();

    const wake = (): void => {
        frame.wake();
    };
    // A silence from the visitor lets him tidy up by himself; any press or key ends it.
    const quiet = new Quiet({
        clock,
        after: QUIET_AFTER,
        onQuiet: (): void => {
            events.emit('visitor.idle', undefined);
        },
    });
    for (const type of ['pointerdown', 'keydown']) {
        window.addEventListener(
            type,
            () => {
                // The game clock stands still while the loop sleeps: catch it up first, or the
                // silence would be measured from a stale time.
                wake();
                visitor.touch();
                quiet.touch();
            },
            { capture: true, signal: abort.signal },
        );
    }

    // The scene holds the content and the monkey, so a press on either reaches the hand.
    const input = new Input({
        root: stage,
        clock,
        signal: abort.signal,
        hooks: {
            pick: (target, at): number | undefined => {
                // The dropped cigarette comes first: it is small, and lies over the page.
                if (at && scene.world.cigaretteNear(at)) {
                    return CIGARETTE;
                }
                if (monkey.look.contains(target)) {
                    return MONKEY;
                }
                const id = pieceAt(scene.measured, target);
                return id !== undefined &&
                    scene.measured.specs[id]?.traits.grabbable
                    ? id
                    : undefined;
            },
            grab: (id, at): boolean => scene.world.grab(id, at),
            drag: (to): void => {
                scene.world.drag(to);
            },
            release: (velocity): void => {
                scene.world.release(velocity);
            },
            aim: (x): void => {
                scene.world.aim(x);
            },
            wake,
        },
    });

    // He snatched the cigarette from the hand, or gave up on it there: the world let go, and the
    // hand has nothing to drag or throw any more.
    const handFree = (): void => {
        if (input.held && !scene.world.holding) {
            input.cancel();
        }
    };

    // The page shows what the physics says: a state on the element for the CSS to style.
    const show = (
        state: 'pinned' | 'loose' | 'held',
        { id }: { id: number },
    ): void => {
        const element = scene.measured.elements.get(id);
        if (element) {
            setState(element, state);
            // A piece that leaves home takes no squash with it: it would stretch its placement.
            landings.still(element);
        }
    };
    const unsubscribe = [
        activity.stop,
        turns.stop,
        visitor.stop,
        wrecks.stop,
        breakage.stop,
        caught.stop,
        cigarette.stop,
        quiet.stop,
        // Whatever happens may start a behaviour, which needs the clock to run.
        events.onAny(() => {
            frame.wake();
        }),
        events.on('item.freed', (payload) => {
            show('loose', payload);
        }),
        events.on('item.grabbed', (payload) => {
            show('held', payload);
        }),
        events.on('item.dropped', (payload) => {
            show('loose', payload);
        }),
        events.on('item.thrown', (payload) => {
            show('loose', payload);
        }),
        events.on('item.restored', (payload) => {
            show('pinned', payload);
            const element = scene.measured.elements.get(payload.id);
            if (element) {
                clearPlacement(element);
            }
            landings.land(scene.measured, payload.id);
            // The last piece home is the end of the work: the soot goes with it.
            if (scene.world.allHome()) {
                scorches.clear();
            }
        }),
        events.on('rebuild.requested', () => {
            scorches.clear();
        }),
        events.on('cig.discarded', ({ at }) => {
            blasts.puff(at);
            handFree();
        }),
        events.on('cig.snatched', handFree),
        events.on('bomb.exploded', ({ id, at, radius }) => {
            bombs.remove(id);
            blasts.add(at, radius);
            scorches.add(at);
            if (!calm) {
                shake.trigger(SHAKE);
            }
        }),
    ];

    const reset = (): void => {
        for (const element of scene.measured.elements.values()) {
            resetPiece(element);
        }
        landings.clear();
        scorches.clear();
        bombs.clear();
        lostCigarette.clear();
        blasts.clear();
        tornado.clear();
        shake.stop();
    };

    const remeasure = (): void => {
        resizing = false;
        scene.world.dispose();
        input.cancel();
        reset();
        scene = build(scene.monkey.position.x);
    };

    window.addEventListener(
        'resize',
        () => {
            // The ground sits at the bottom of the scene (`svh`, so the toolbar of a phone never
            // moves it): measure again when a real resize changed the width or the floor.
            const now = measureBounds(scrollOffset());
            if (
                now.width === scene.bounds.width &&
                now.floor === scene.bounds.floor
            ) {
                // Back to the built layout: no rebuild is owed any more.
                cancelResize?.();
                cancelResize = undefined;
                resizing = false;
                return;
            }
            cancelResize?.();
            resizing = true;
            cancelResize = clock.after(RESIZE_DELAY, remeasure);
            frame.wake();
        },
        { signal: abort.signal },
    );

    const live = (action: () => void): void => {
        if (!abort.signal.aborted) {
            action();
            frame.wake();
        }
    };

    return {
        events,
        engine,
        calm,
        aim: (view): Point => aimAt(view, scene.world.centres()),
        bomb: (at): void => {
            live(() => {
                scene.world.placeBomb(at);
            });
        },
        tornado: (at): void => {
            live(() => {
                scene.world.startTornado(at.x);
            });
        },
        setZeroGravity: (on): void => {
            live(() => {
                scene.world.setZeroGravity(on);
            });
        },
        restore: (id): void => {
            live(() => {
                const wasHeld = scene.world.holding;
                scene.world.restore(id);
                // Restoring the held piece lets go of it: the hand is free again.
                if (wasHeld && !scene.world.holding) {
                    input.cancel();
                }
            });
        },
        clearScorches: (): void => {
            scorches.clear();
        },
        rebuild: (wish): void => {
            live(() => {
                events.emit('rebuild.requested', wish);
            });
        },
        // Safe to call twice: each step is.
        stop: (): void => {
            abort.abort();
            frame.stop();
            for (const off of unsubscribe) {
                off();
            }
            engine.stop();
            monkey.stop();
            scene.world.dispose();
            reset();
        },
    };
};
