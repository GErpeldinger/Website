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
import { senses } from './monkey/senses';
import {
    clearPlacement,
    hasMoved,
    measureBounds,
    measurePieces,
    measureSky,
    measureViewport,
    isControl,
    pieceAt,
    prefersReducedMotion,
    resetPiece,
    scrollOffset,
    setState,
    writePlacements,
    type Measured,
    type PageBounds,
} from './page/page';
import { Blasts } from './page/blasts';
import { Bombs } from './page/bombs';
import { Cracks } from './page/cracks';
import { Landings } from './page/landings';
import { LostCigarette } from './page/lost_cigarette';
import { Scorches } from './page/scorches';
import { Shake } from './page/shake';
import { splitWords } from './page/split';
import { Tornado } from './page/tornado';
import type { MonkeyBody } from './physics/monkey_body';
import { CIGARETTE, PhysicsWorld } from './physics/world';
import type { Backdrop, CigaretteView, Perch } from './physics/world';
import { catches } from './ports/catches';
import { chance } from './ports/chance';
import { deviceTier, MOST_FLYING } from './ports/device_tier';
import { stopAll } from './ports/listening';
import { aim } from './ports/aim';
import { mischief } from './ports/mischief';
import { monkeyActivity } from './ports/monkey_activity';
import { measureBackdrop } from './page/backdrop';
import { sneezes, thefts } from './ports/monkey_cigarette';
import type { Scenery } from './ports/scenery';
import { monkeyWreck } from './ports/monkey_wreck';
import { variety } from './ports/variety';
import { visitorPresence } from './ports/visitor';
import { registered } from './registry/behaviours';
import { planes } from './sky/planes';
import type { GameTier } from './tier/tier';

// What the dock, the monkey and the Rebuild call. Positions are page coordinates.
export interface Game {
    readonly events: EventBus<GameEvents>;
    // The actors' Brains: whoever builds an actor's Motor attaches it here.
    readonly engine: Engine;
    // True when the tornado, the shake and the particles are off (reduced motion, or the lite
    // tier): the dock then hides the tornado.
    readonly calm: boolean;
    readonly tier: GameTier;
    // The monkey is off the page's road, in what the background shows.
    readonly inBackground: boolean;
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
    // Sends the monkey up to the first of these points he has a way to, onto a roof by the one that is said
    // (`climb.wished`).
    climb(to: readonly Point[], by?: string): void;
    // Where he can climb to from the floor and stay, on the page as it is now.
    readonly perches: readonly Perch[];
    // Changes which elements are pieces, then measures the page again: at once while it is whole and
    // still, or as soon as it is. A later call takes the place of one that waits.
    reshape(change: () => void): void;
    // The background is there, with the places the monkey can go to, or gone: he falls from it.
    showScenery(shown: Scenery | undefined): void;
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
    bounds: PageBounds;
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
    const now = (): number => clock.now();
    const visitor = visitorPresence(events, clock);
    const shake = new Shake(root, random);
    // What his behaviours know of what happened, from the bus.
    const listening = [
        monkeyActivity(events, now),
        variety(events, random),
        visitor,
        monkeyWreck(events, {
            now,
            away: () => scene.world.placements().length,
        }),
        mischief(events, now),
        aim(events),
        catches(events),
        sneezes(events, now, random),
        thefts(events, now),
        planes({
            sky: () => measureSky(root),
            events,
            clock,
            random,
            still: reducedMotion,
            calm,
            shake,
            world: () => scene.world,
        }),
    ];
    const engine = new Engine({
        events,
        clock,
        random,
        behaviours: options.behaviours ?? registered,
        lines: options.lines,
        sources: [
            (): { reducedMotion: boolean } => ({ reducedMotion }),
            deviceTier(tier),
            ...senses({
                scene: () => scene,
                motor: () => monkey.motor,
                scenery: () => scenery,
            }),
            ...listening.map(({ source }) => source),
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
    const cracks = new Cracks(stage);
    const landings = new Landings(reducedMotion);
    const bombs = new Bombs(stage, calm);
    const lostCigarette = new LostCigarette(stage, calm);
    const tornado = new Tornado(stage, clock, () => scene.bounds.floor);
    const blasts = new Blasts({ parent: stage, clock, random, calm });
    let resizing = false;
    let turning = false;
    let scenery: Scenery | undefined;
    // Measured when it is asked for, once the page or the picture has changed.
    let backdrop: Backdrop | undefined;
    let reshaping: (() => void) | undefined;
    let cancelResize: (() => void) | undefined;

    // The monkey stands on the ground at `monkeyX`.
    const build = (monkeyX: number): Scene => {
        splitWords(root);
        const scroll = scrollOffset();
        const measured = measurePieces(root, scroll);
        const bounds = measureBounds(scroll);
        const world = new PhysicsWorld(bounds, measured.specs, {
            events,
            clock,
            random,
            calm,
            tall: !reducedMotion,
            backdrop: (): Backdrop =>
                (backdrop ??= measureBackdrop(root, scrollOffset(), scenery)),
            smoked: (): CigaretteView | undefined => monkey.cigarette,
        });
        const body = world.addMonkey(monkeyX);
        return { world, measured, bounds, monkey: body };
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
            reshapeOnceWhole();
        },
        idle: (): boolean =>
            scene.world.resting && !shake.active && !resizing && !monkey.busy,
    });

    const wake = (): void => {
        frame.wake();
    };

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
        scenery: (): Scenery | undefined => scenery,
        wake,
    });
    engine.attach('monkey', monkey.motor, { speaks: true });
    monkey.step(0);
    events.emit('visitor.arrived', undefined);
    // The Brain's idle timer is on the game clock: the loop runs once, then sleeps to that timer.
    wake();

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
        signal: abort.signal,
        hooks: {
            pick: (target, at, pointerType): number | undefined => {
                const id = pieceAt(scene.measured, target);
                if (id === undefined && isControl(target)) {
                    return undefined;
                }
                // The dropped cigarette comes first: it is small, and lies over the page.
                if (at && scene.world.cigaretteNear(at)) {
                    return CIGARETTE;
                }
                // A piece in front of him in the background comes before him.
                if (id !== undefined) {
                    return scene.measured.specs[id]?.traits.grabbable
                        ? id
                        : undefined;
                }
                return monkey.pick(target, at, pointerType);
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

    // The world let go of what the visitor held (the cigarette snatched or given up on, a piece
    // sent home): the hand has nothing to drag or throw any more.
    const handFree = (): void => {
        if (input.held && !scene.world.holding) {
            input.cancel();
        }
    };

    // The page shows what the physics says: a state on the element for the CSS to style.
    const show =
        (state: 'pinned' | 'loose' | 'held') =>
        ({ id }: { id: number }): void => {
            const element = scene.measured.elements.get(id);
            if (element) {
                setState(element, state);
                // A piece that leaves home takes no squash with it: it would stretch its placement.
                landings.still(element);
            }
        };
    const stopListening = stopAll([
        ...listening.map(({ stop }) => stop),
        quiet.stop,
        // Whatever happens may start a behaviour, which needs the clock to run.
        events.onAny(wake),
        events.on('item.freed', show('loose')),
        events.on('item.grabbed', show('held')),
        events.on('item.dropped', show('loose')),
        events.on('item.thrown', show('loose')),
        events.on('item.bumped', ({ id, velocity }) => {
            landings.bump(scene.measured, id, velocity);
        }),
        events.on('item.planted', ({ id, at, span }) => {
            cracks.add(id, at, span);
        }),
        events.on('item.uprooted', ({ id }) => {
            cracks.remove(id);
        }),
        events.on('item.restored', show('pinned')),
        events.on('item.restored', ({ id }) => {
            const element = scene.measured.elements.get(id);
            if (element) {
                clearPlacement(element);
            }
            landings.land(scene.measured, id);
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
    ]);

    const reset = (): void => {
        for (const element of scene.measured.elements.values()) {
            resetPiece(element);
        }
        landings.clear();
        scorches.clear();
        cracks.clear();
        bombs.clear();
        lostCigarette.clear();
        blasts.clear();
        tornado.clear();
        shake.stop();
    };

    const remeasure = (): void => {
        scene.world.dispose();
        input.cancel();
        reset();
        scene = build(scene.monkey.position.x);
        events.emit('page.measured', undefined);
        backdrop = undefined;
    };

    // What is in play would be lost with the old world, and the monkey starts anew on the floor: he
    // would drop from a piece he stands on. In the background he keeps his place.
    const whole = (): boolean =>
        scene.monkey.grounded &&
        (scene.monkey.onFloor || scene.monkey.away) &&
        scene.world.monkeyFree &&
        scene.world.cigaretteState === 'lit' &&
        !scene.world.zeroGravity &&
        scene.world.allHome() &&
        !scene.world.holding &&
        !scene.world.tornado() &&
        scene.world.bombs().length === 0;
    const reshapeOnceWhole = (): void => {
        if (reshaping && whole()) {
            reshaping();
            reshaping = undefined;
            remeasure();
        }
    };

    // The ground sits at the bottom of the scene (`svh`, so the toolbar of a phone never moves it):
    // measure again when a real resize changed the layout. Turned over, a phone says no resize, and may
    // only say later where its notch is: what changed is then known at the end of the delay.
    const relayout = (turned: boolean) => (): void => {
        const moved = (): boolean =>
            hasMoved(scene.bounds, measureBounds(scrollOffset()));
        // Back to the built layout, no rebuild is owed any more.
        cancelResize?.();
        // A resize between the turn and the new place of the notch leaves the turn owed.
        turning ||= turned;
        resizing = turning || moved();
        if (resizing) {
            cancelResize = clock.after(RESIZE_DELAY, () => {
                resizing = turning = false;
                if (moved()) {
                    remeasure();
                }
            });
            wake();
        }
    };
    const { signal } = abort;
    window.addEventListener('resize', relayout(false), { signal });
    screen.orientation.addEventListener('change', relayout(true), { signal });

    // What the page asks for: nothing once the game has stopped, and the loop runs to show it.
    const live =
        <Args extends unknown[]>(action: (...args: Args) => void) =>
        (...args: Args): void => {
            if (!abort.signal.aborted) {
                action(...args);
                wake();
            }
        };

    return {
        events,
        engine,
        calm,
        tier,
        get perches(): readonly Perch[] {
            return scene.world.climb.perches;
        },
        get inBackground(): boolean {
            return monkey.motor.away;
        },
        aim: (view): Point => aimAt(view, scene.world.centres()),
        bomb: live((at) => {
            scene.world.placeBomb(at);
        }),
        tornado: live(({ x }) => {
            scene.world.startTornado(x);
        }),
        setZeroGravity: live((on) => {
            scene.world.setZeroGravity(on);
        }),
        restore: live((id) => {
            scene.world.restore(id);
            handFree();
        }),
        clearScorches: (): void => {
            scorches.clear();
        },
        climb: live((to: readonly Point[], by?: string) => {
            events.emit('climb.wished', { to, by });
        }),
        rebuild: live((wish) => {
            events.emit('rebuild.requested', wish);
        }),
        reshape: live((change) => {
            reshaping = change;
        }),
        showScenery: live((shown) => {
            scenery = shown;
            backdrop = undefined;
        }),
        // Safe to call twice: each step is.
        stop: (): void => {
            abort.abort();
            frame.stop();
            stopListening();
            engine.stop();
            monkey.stop();
            scene.world.dispose();
            reset();
            splitWords(root, false);
        },
    };
};
